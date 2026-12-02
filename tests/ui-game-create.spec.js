import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const API_URL = 'http://localhost:8080/api';

test('ADMIN can create a game through React UI', async ({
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

    // Use an existing developer to avoid leaving test developers.
    const developerResponse = await request.get(
        `${API_URL}/developers`,
        { headers }
    );

    expect(developerResponse.ok()).toBeTruthy();

    const developers = await developerResponse.json();
    expect(developers.length).toBeGreaterThan(0);

    const developerName = developers[0].name;
    const gameTitle = `UI Test Game ${Date.now()}`;

    let createdGameId = null;

    try {
        // Restore the authenticated session before loading React.
        await page.addInitScript((idToken) => {
            if (window.location.origin === 'http://localhost:5173') {
                sessionStorage.setItem('googleIdToken', idToken);
            }
        }, token);

        await page.goto('/');

        // Wait for the authenticated application.
        await expect(
            page.getByRole('button', { name: 'Sign Out' })
        ).toBeVisible();

        await expect(
            page.getByRole('button', { name: 'Add Game' })
        ).toBeVisible();

        // Fill the real React form fields.
        await page.getByLabel('Game Title').fill(gameTitle);

        await page.getByLabel('Genre', { exact: true })
            .fill('Action');

        await page.getByLabel('Developer')
            .fill(developerName);

        await page.getByLabel('Rating')
            .fill('8.5');

        // Click the real Add Game button.
        await page.getByRole('button', {
            name: 'Add Game'
        }).click();

        // Verify the new game appears in the UI.
        const gameCard = page.locator('.game-card')
            .filter({ hasText: gameTitle });

        await expect(gameCard).toBeVisible();
        await expect(gameCard).toContainText('Action');
        await expect(gameCard).toContainText('8.5');

        // Verify that the search UI can find the game.
        await page.getByPlaceholder('Search games...')
            .fill(gameTitle);

        await expect(gameCard).toBeVisible();

        await expect(
            page.locator('.game-card')
        ).toHaveCount(1);

        console.log('Game successfully created through UI.');
        console.log('Game title:', gameTitle);

    } finally {
        // Clean up only the uniquely named test game.
        const gamesResponse = await request.get(
            `${API_URL}/games`,
            { headers }
        );

        if (gamesResponse.ok()) {
            const games = await gamesResponse.json();
            const createdGame = games.find(
                (game) => game.title === gameTitle
            );

            if (createdGame) {
                createdGameId = createdGame.id;

                const deleteResponse = await request.delete(
                    `${API_URL}/games/${createdGameId}`,
                    { headers }
                );

                expect(deleteResponse.ok()).toBeTruthy();

                console.log('Test game deleted:', createdGameId);
            }
        }
    }
});
