import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const API_URL = 'http://localhost:8080/api';

test('ADMIN can delete a game through React UI', async ({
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

    const gameTitle = `UI Delete Test ${Date.now()}`;
    let gameId = null;

    // Retrieve an existing developer.
    const developerResponse = await request.get(
        `${API_URL}/developers`,
        { headers }
    );

    expect(
        developerResponse.status(),
        'Developer API authentication failed'
    ).toBe(200);

    const developers = await developerResponse.json();
    expect(developers.length).toBeGreaterThan(0);

    try {
        // Create test data using the API.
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

        // Restore the ADMIN session before React loads.
        await page.addInitScript((idToken) => {
            if (window.location.origin === 'http://localhost:5173') {
                sessionStorage.setItem('googleIdToken', idToken);
            }
        }, token);

        await page.goto('/');

        await expect(
            page.getByRole('button', { name: 'Sign Out' })
        ).toBeVisible();

        // Search for our unique test game.
        await page.getByPlaceholder('Search games...')
            .fill(gameTitle);

        const gameCard = page.locator('.game-card')
            .filter({ hasText: gameTitle });

        await expect(gameCard).toBeVisible();

        // Handle browser confirmation and success dialogs.
        const dialogMessages = [];

        page.on('dialog', async (dialog) => {
            dialogMessages.push(dialog.message());

            if (dialog.type() === 'confirm') {
                await dialog.accept();
            } else {
                await dialog.dismiss();
            }
        });

        // Click the real React Delete button.
        await gameCard.getByRole('button', {
            name: 'Delete'
        }).click();

        // Verify the game disappears from the UI.
        await expect(gameCard).toHaveCount(0);

        // Verify the confirmation dialog appeared.
        expect(dialogMessages).toContain(
            'Are you sure you want to delete this game?'
        );

        // Verify the game no longer exists in PostgreSQL.
        const verifyResponse = await request.get(
            `${API_URL}/games`,
            { headers }
        );

        expect(verifyResponse.ok()).toBeTruthy();

        const games = await verifyResponse.json();

        expect(
            games.find((game) => game.id === gameId)
        ).toBeUndefined();

        console.log('Game deleted successfully through UI.');
        console.log('Deleted game ID:', gameId);

        gameId = null;

    } finally {
        // Clean up if the test fails before deletion.
        if (gameId !== null) {
            const cleanupResponse = await request.delete(
                `${API_URL}/games/${gameId}`,
                { headers }
            );

            console.log(
                'Cleanup HTTP status:',
                cleanupResponse.status()
            );
        }
    }
});
