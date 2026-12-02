import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const API_URL = 'http://localhost:8080/api';

test('USER can access games but cannot see ADMIN controls', async ({
                                                                       page,
                                                                       request
                                                                   }) => {
    // Read the existing ADMIN and USER tokens.
    const adminToken = readFileSync(
        'playwright/.auth/e2e-token.txt',
        'utf8'
    ).trim();

    const userToken = readFileSync(
        'playwright/.auth/e2e-user-token.txt',
        'utf8'
    ).trim();

    const adminHeaders = {
        Authorization: `Bearer ${adminToken}`
    };

    const userHeaders = {
        Authorization: `Bearer ${userToken}`
    };

    const gameTitle = `USER UI Test ${Date.now()}`;
    let gameId = null;

    // Verify USER authentication and role.
    const userResponse = await request.get(
        `${API_URL}/users/me`,
        { headers: userHeaders }
    );

    expect(
        userResponse.status(),
        'USER token is invalid or expired'
    ).toBe(200);

    const user = await userResponse.json();
    expect(user.role).toBe('USER');

    try {
        // Retrieve an existing developer using ADMIN.
        const developerResponse = await request.get(
            `${API_URL}/developers`,
            { headers: adminHeaders }
        );

        expect(
            developerResponse.status(),
            'ADMIN token is invalid or expired'
        ).toBe(200);

        const developers = await developerResponse.json();
        expect(developers.length).toBeGreaterThan(0);

        // Create temporary test data through the ADMIN API.
        const createResponse = await request.post(
            `${API_URL}/games`,
            {
                headers: adminHeaders,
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

        // Insert USER token before the React application loads.
        await page.addInitScript((token) => {
            if (window.location.origin === 'http://localhost:5173') {
                sessionStorage.setItem('googleIdToken', token);
            }
        }, userToken);

        // Open Game Manager in Chromium.
        await page.goto('/');

        // Verify authenticated USER interface.
        await expect(
            page.getByRole('button', { name: 'Sign Out' })
        ).toBeVisible();

        await expect(
            page.locator('.user-role')
        ).toHaveText('USER');

        console.log('USER authentication passed.');

        // Verify access to the Games section.
        await expect(
            page.getByRole('heading', { name: 'Your Games' })
        ).toBeVisible();

        // Search for the temporary game.
        await page.getByPlaceholder('Search games...')
            .fill(gameTitle);

        const gameCard = page.locator('.game-card')
            .filter({ hasText: gameTitle });

        await expect(gameCard).toBeVisible();

        console.log('USER can view games.');

        // ADMIN dashboard should not appear.
        await expect(
            page.getByRole('region', { name: 'Admin Dashboard' })
        ).toHaveCount(0);

        console.log('ADMIN Dashboard correctly hidden.');

        // Delete button should not appear for USER.
        await expect(
            gameCard.getByRole('button', { name: 'Delete' })
        ).toHaveCount(0);

        console.log('Delete button correctly hidden.');

        // USER should still have access to searching.
        await expect(
            page.getByPlaceholder('Search games...')
        ).toBeVisible();

        console.log('USER interface permissions verified.');

    } finally {
        // ADMIN deletes the temporary test game.
        if (gameId !== null) {
            const cleanupResponse = await request.delete(
                `${API_URL}/games/${gameId}`,
                { headers: adminHeaders }
            );

            expect(cleanupResponse.ok()).toBeTruthy();

            console.log('Test game cleaned up:', gameId);
        }
    }
});