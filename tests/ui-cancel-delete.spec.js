import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const API_URL = 'http://localhost:8080/api';

test('ADMIN can cancel deletion without removing a game', async ({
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

    const gameTitle = `UI Cancel Delete ${Date.now()}`;
    let gameId = null;
    let deleteRequests = 0;

    try {
        // Get an existing developer.
        const developerResponse = await request.get(
            `${API_URL}/developers`,
            { headers }
        );

        expect(developerResponse.status()).toBe(200);

        const developers = await developerResponse.json();
        expect(developers.length).toBeGreaterThan(0);

        // Create a temporary game through the API.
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

        // Restore ADMIN session before React loads.
        await page.addInitScript((idToken) => {
            if (window.location.origin === 'http://localhost:5173') {
                sessionStorage.setItem('googleIdToken', idToken);
            }
        }, token);

        // Track browser DELETE requests.
        page.on('request', (req) => {
            if (
                req.method() === 'DELETE' &&
                req.url() === `${API_URL}/games/${gameId}`
            ) {
                deleteRequests++;
            }
        });

        await page.goto('/');

        await expect(
            page.getByRole('button', { name: 'Sign Out' })
        ).toBeVisible();

        // Search for the test game.
        await page.getByPlaceholder('Search games...')
            .fill(gameTitle);

        const gameCard = page.locator('.game-card')
            .filter({ hasText: gameTitle });

        await expect(gameCard).toBeVisible();

        // TEST A: Dismiss the confirmation dialog.
        let confirmationMessage = '';

        page.once('dialog', async (dialog) => {
            confirmationMessage = dialog.message();

            expect(dialog.type()).toBe('confirm');

            await dialog.dismiss();
        });

        await gameCard.getByRole('button', {
            name: 'Delete'
        }).click();

        expect(confirmationMessage).toBe(
            'Are you sure you want to delete this game?'
        );

        console.log('Delete confirmation canceled.');

        // TEST B: Verify the game remains in the UI.
        await expect(gameCard).toBeVisible();

        // Verify the browser did not send a DELETE request.
        expect(deleteRequests).toBe(0);

        // TEST C: Verify the game still exists in PostgreSQL.
        const verifyResponse = await request.get(
            `${API_URL}/games`,
            { headers }
        );

        expect(verifyResponse.ok()).toBeTruthy();

        const games = await verifyResponse.json();
        const savedGame = games.find(
            (game) => game.id === gameId
        );

        expect(savedGame).toBeDefined();
        expect(savedGame.title).toBe(gameTitle);

        console.log('Game remains in the UI and PostgreSQL.');

    } finally {
        // Clean up the temporary game using the ADMIN API.
        if (gameId !== null) {
            const cleanupResponse = await request.delete(
                `${API_URL}/games/${gameId}`,
                { headers }
            );

            expect(cleanupResponse.ok()).toBeTruthy();

            console.log('Test game cleaned up:', gameId);
        }
    }
});
