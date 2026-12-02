import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const API_URL = 'http://localhost:8080/api';

test('ADMIN can edit a game through React UI', async ({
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

    const originalTitle = `UI Edit Test ${Date.now()}`;
    const updatedTitle = `${originalTitle} Updated`;

    let gameId = null;

    // Retrieve an existing developer.
    const developerResponse = await request.get(
        `${API_URL}/developers`,
        { headers }
    );

    console.log(
        'Developer API HTTP Status:',
        developerResponse.status()
    );

    if (!developerResponse.ok()) {
        console.log(
            'Developer API Error:',
            await developerResponse.text()
        );
    }

    expect(developerResponse.ok()).toBeTruthy();


    expect(developerResponse.ok()).toBeTruthy();

    const developers = await developerResponse.json();
    expect(developers.length).toBeGreaterThan(0);

    try {
        // Prepare the test record through the API.
        const createResponse = await request.post(
            `${API_URL}/games`,
            {
                headers,
                data: {
                    title: originalTitle,
                    genre: 'Action',
                    rating: 7.5,
                    developerId: developers[0].id
                }
            }
        );

        expect(createResponse.ok()).toBeTruthy();

        const game = await createResponse.json();
        gameId = game.id;

        // Restore authenticated session.
        await page.addInitScript((idToken) => {
            if (window.location.origin === 'http://localhost:5173') {
                sessionStorage.setItem('googleIdToken', idToken);
            }
        }, token);

        await page.goto('/');

        await expect(
            page.getByRole('button', { name: 'Sign Out' })
        ).toBeVisible();

        // Find the game through the search interface.
        await page.getByPlaceholder('Search games...')
            .fill(originalTitle);

        const gameCard = page.locator('.game-card')
            .filter({ hasText: originalTitle });

        await expect(gameCard).toBeVisible();

        // Click the actual Edit button.
        await gameCard.getByRole('button', {
            name: 'Edit'
        }).click();

        // Verify form switches to edit mode.
        await expect(
            page.getByRole('heading', { name: 'Edit Game' })
        ).toBeVisible();

        await expect(
            page.getByLabel('Game Title')
        ).toHaveValue(originalTitle);

        // Modify the game using real input fields.
        await page.getByLabel('Game Title')
            .fill(updatedTitle);

        await page.getByLabel('Genre', { exact: true })
            .fill('RPG');

        await page.getByLabel('Rating')
            .fill('9.2');

        // Click the real Update Game button.
        await page.getByRole('button', {
            name: 'Update Game'
        }).click();

        // Verify the updated game appears.
        const updatedCard = page.locator('.game-card')
            .filter({ hasText: updatedTitle });

        await expect(updatedCard).toBeVisible();
        await expect(updatedCard).toContainText('RPG');
        await expect(updatedCard).toContainText('9.2');

        // Verify the database contains the changes.
        const verifyResponse = await request.get(
            `${API_URL}/games`,
            { headers }
        );

        expect(verifyResponse.ok()).toBeTruthy();

        const games = await verifyResponse.json();
        const updatedGame = games.find(
            (item) => item.id === gameId
        );

        expect(updatedGame).toBeDefined();
        expect(updatedGame.title).toBe(updatedTitle);
        expect(updatedGame.genre).toBe('RPG');
        expect(Number(updatedGame.rating)).toBe(9.2);

        console.log('Game successfully edited through UI.');
        console.log('Updated game ID:', gameId);

    } finally {
        // Remove only the game created for this test.
        if (gameId !== null) {
            const deleteResponse = await request.delete(
                `${API_URL}/games/${gameId}`,
                { headers }
            );

            expect(deleteResponse.ok()).toBeTruthy();

            console.log('Test game cleaned up:', gameId);
        }
    }
});
