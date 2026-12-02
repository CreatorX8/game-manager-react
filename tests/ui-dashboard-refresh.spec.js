import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const API_URL = 'http://localhost:8080/api';

test('ADMIN Dashboard refreshes game statistics', async ({
                                                             page,
                                                             request
                                                         }) => {
    const token = readFileSync(
        'playwright/.auth/e2e-token.txt',
        'utf8'
    ).trim();

    const headers = {
        Authorization: `Bearer ${token}`
    };

    const gameTitle = `UI Dashboard Refresh ${Date.now()}`;
    let gameId = null;

    try {
        // TEST A: Verify ADMIN access.
        const authResponse = await request.get(
            `${API_URL}/users/me`,
            { headers }
        );

        expect(authResponse.status()).toBe(200);

        const currentUser = await authResponse.json();
        expect(currentUser.role).toBe('ADMIN');

        console.log('ADMIN authentication verified.');

        // Retrieve the initial game count.
        const initialResponse = await request.get(
            `${API_URL}/games`,
            { headers }
        );

        expect(initialResponse.ok()).toBeTruthy();

        const initialGames = await initialResponse.json();
        const initialGameCount = initialGames.length;

        console.log('Initial game count:', initialGameCount);

        // Retrieve an existing developer.
        const developerResponse = await request.get(
            `${API_URL}/developers`,
            { headers }
        );

        expect(developerResponse.ok()).toBeTruthy();

        const developers = await developerResponse.json();
        expect(developers.length).toBeGreaterThan(0);

        // Restore ADMIN session before React loads.
        await page.addInitScript((idToken) => {
            if (window.location.origin === 'http://localhost:5173') {
                sessionStorage.setItem('googleIdToken', idToken);
            }
        }, token);

        await page.goto('/');

        // TEST B: Verify ADMIN Dashboard appears.
        const dashboard = page.getByRole('region', {
            name: 'Admin Dashboard'
        });

        await expect(dashboard).toBeVisible();

        await expect(
            dashboard.getByRole('heading', { name: 'Dashboard' })
        ).toBeVisible();

        const refreshButton = dashboard.getByRole('button', {
            name: /Refresh stats/i
        });

        await expect(refreshButton).toBeVisible();

        console.log('ADMIN Dashboard loaded successfully.');

        // TEST C: Create a new game directly through the API.
        const createResponse = await request.post(
            `${API_URL}/games`,
            {
                headers,
                data: {
                    title: gameTitle,
                    genre: 'Action',
                    rating: 8.5,
                    developerId: developers[0].id
                }
            }
        );

        expect(createResponse.ok()).toBeTruthy();

        const createdGame = await createResponse.json();
        gameId = createdGame.id;

        // Verify database game count increased.
        const updatedResponse = await request.get(
            `${API_URL}/games`,
            { headers }
        );

        expect(updatedResponse.ok()).toBeTruthy();

        const updatedGames = await updatedResponse.json();

        expect(updatedGames.length).toBe(
            initialGameCount + 1
        );

        console.log('New game added to PostgreSQL.');

        // TEST D: Click the actual Refresh stats button.
        // Wait for the dashboard request triggered by the click.
        const [dashboardResponse] = await Promise.all([
            page.waitForResponse(response =>
                response.url().includes('/api/admin/dashboard') &&
                response.request().method() === 'GET'
            ),

            refreshButton.click()
        ]);

        expect(dashboardResponse.status()).toBe(200);

        console.log('Refresh stats button triggered API request.');

        // TEST E: Verify the dashboard shows the updated count.
        const totalGamesLabel = dashboard.getByText(
            'Total Games',
            { exact: true }
        );

        await expect(totalGamesLabel).toBeVisible();


        const totalGamesStat = totalGamesLabel.locator('..');

// Verify the displayed game count matches PostgreSQL.
        await expect(totalGamesStat).toContainText(
            String(updatedGames.length)
        );

        console.log(
            'Dashboard Total Games updated to:',
            updatedGames.length
        );

    } finally {
        // Remove the temporary game.
        if (gameId !== null) {
            const cleanupResponse = await request.delete(
                `${API_URL}/games/${gameId}`,
                {headers}
            );

            expect(cleanupResponse.ok()).toBeTruthy();

            console.log('Temporary game cleaned up:', gameId);
        }
    }
});
