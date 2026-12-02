import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const API_URL = 'http://localhost:8080/api';

test('Game form validates required fields and rating limits', async ({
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

    const gameTitle = `UI Validation Test ${Date.now()}`;
    let createdGameId = null;
    let gamePostCount = 0;

    // Check ADMIN authentication.
    const authResponse = await request.get(
        `${API_URL}/users/me`,
        { headers }
    );

    expect(authResponse.status()).toBe(200);

    const currentUser = await authResponse.json();
    expect(currentUser.role).toBe('ADMIN');

    // Reuse an existing developer.
    const developerResponse = await request.get(
        `${API_URL}/developers`,
        { headers }
    );

    expect(developerResponse.status()).toBe(200);

    const developers = await developerResponse.json();
    expect(developers.length).toBeGreaterThan(0);

    try {
        // Restore ADMIN session.
        await page.addInitScript((idToken) => {
            if (window.location.origin === 'http://localhost:5173') {
                sessionStorage.setItem('googleIdToken', idToken);
            }
        }, token);

        // Count game creation requests.
        page.on('request', (req) => {
            if (
                req.method() === 'POST' &&
                req.url() === `${API_URL}/games`
            ) {
                gamePostCount++;
            }
        });

        await page.goto('/');

        const title = page.getByLabel('Game Title');
        const genre = page.getByLabel('Genre', {
            exact: true
        });
        const developer = page.getByLabel('Developer');
        const rating = page.getByLabel('Rating');

        const addButton = page.getByRole('button', {
            name: 'Add Game'
        });

        await expect(addButton).toBeVisible();

        // TEST A: Submit empty form.
        await addButton.click();

        expect(
            await title.evaluate((element) =>
                element.validity.valueMissing
            )
        ).toBe(true);

        expect(gamePostCount).toBe(0);

        console.log('Empty form validation passed.');

        // Fill all required fields except developer.
        await title.fill(gameTitle);
        await genre.fill('Action');
        await rating.fill('8.5');

        // TEST B: Missing developer.
        await addButton.click();

        expect(
            await developer.evaluate((element) =>
                element.validity.valueMissing
            )
        ).toBe(true);

        expect(gamePostCount).toBe(0);

        console.log('Required developer validation passed.');

        // Fill developer.
        await developer.fill(developers[0].name);

        // TEST C: Rating below zero.
        await rating.fill('-1');
        await addButton.click();

        expect(
            await rating.evaluate((element) =>
                element.validity.rangeUnderflow
            )
        ).toBe(true);

        expect(gamePostCount).toBe(0);

        console.log('Minimum rating validation passed.');

        // TEST D: Rating above ten.
        await rating.fill('11');
        await addButton.click();

        expect(
            await rating.evaluate((element) =>
                element.validity.rangeOverflow
            )
        ).toBe(true);

        expect(gamePostCount).toBe(0);

        console.log('Maximum rating validation passed.');

        // TEST E: Correct the input and submit.
        await rating.fill('8.5');

        await expect(rating).toHaveValue('8.5');

        await addButton.click();

        const gameCard = page.locator('.game-card')
            .filter({ hasText: gameTitle });

        await expect(gameCard).toBeVisible();

        await expect(gameCard).toContainText('Action');
        await expect(gameCard).toContainText('8.5');

        expect(gamePostCount).toBe(1);

        console.log('Valid game submission passed.');

    } finally {
        // Locate and clean up the created game.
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

                console.log(
                    'Test game cleaned up:',
                    createdGameId
                );
            }
        }
    }
});
