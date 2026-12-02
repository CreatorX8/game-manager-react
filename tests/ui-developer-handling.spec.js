import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const API_URL = 'http://localhost:8080/api';

test('ADMIN can reuse and create developers through React UI', async ({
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

    const unique = Date.now();
    const existingGameTitle = `UI Existing Dev ${unique}`;
    const newGameTitle = `UI New Dev ${unique}`;
    const newDeveloperName = `UI Developer ${unique}`;

    const createdGameIds = [];
    let existingDeveloperId = null;
    let newDeveloperId = null;

    try {
        // Retrieve existing developer records.
        const developerResponse = await request.get(
            `${API_URL}/developers`,
            { headers }
        );

        expect(developerResponse.status()).toBe(200);

        const developersBefore = await developerResponse.json();
        expect(developersBefore.length).toBeGreaterThan(0);

        const existingDeveloper = developersBefore[0];
        existingDeveloperId = existingDeveloper.id;

        // Restore ADMIN session before React loads.
        await page.addInitScript((idToken) => {
            if (window.location.origin === 'http://localhost:5173') {
                sessionStorage.setItem('googleIdToken', idToken);
            }
        }, token);

        await page.goto('/');

        await expect(
            page.getByRole('button', { name: 'Sign Out' })
        ).toBeVisible();

        // Wait until developer data is loaded.
        await expect.poll(async () => {
            const response = await page.request.get(
                `${API_URL}/developers`,
                { headers }
            );
            return response.status();
        }).toBe(200);

        // TEST A: Reuse existing developer (case-insensitive).
        await page.getByLabel('Game Title')
            .fill(existingGameTitle);

        await page.getByLabel('Genre', { exact: true })
            .fill('Action');

        await page.getByLabel('Developer')
            .fill(existingDeveloper.name.toUpperCase());

        await page.getByLabel('Rating')
            .fill('8.0');

        await page.getByRole('button', {
            name: 'Add Game'
        }).click();

        const existingGameCard = page.locator('.game-card')
            .filter({ hasText: existingGameTitle });

        await expect(existingGameCard).toBeVisible();

        // Retrieve created games.
        const gamesResponse = await request.get(
            `${API_URL}/games`,
            { headers }
        );

        expect(gamesResponse.ok()).toBeTruthy();

        const games = await gamesResponse.json();
        const existingGame = games.find(
            (game) => game.title === existingGameTitle
        );

        expect(existingGame).toBeDefined();
        createdGameIds.push(existingGame.id);

        // Confirm the developer was reused.
        const resolvedId =
            existingGame.developerId ??
            existingGame.developer?.id;

        expect(Number(resolvedId)).toBe(
            Number(existingDeveloperId)
        );

        console.log('Existing developer reused successfully.');

        // TEST B: Create a new developer using the UI.
        await page.getByLabel('Game Title')
            .fill(newGameTitle);

        await page.getByLabel('Genre', { exact: true })
            .fill('Strategy');

        await page.getByLabel('Developer')
            .fill(newDeveloperName);

        await page.getByLabel('Rating')
            .fill('9.0');

        await page.getByRole('button', {
            name: 'Add Game'
        }).click();

        const newGameCard = page.locator('.game-card')
            .filter({ hasText: newGameTitle });

        await expect(newGameCard).toBeVisible();

        // Verify the developer was created in PostgreSQL.
        const verifyDevelopers = await request.get(
            `${API_URL}/developers`,
            { headers }
        );

        expect(verifyDevelopers.ok()).toBeTruthy();

        const developersAfter = await verifyDevelopers.json();

        const newDeveloper = developersAfter.find(
            (dev) => dev.name === newDeveloperName
        );

        expect(newDeveloper).toBeDefined();
        newDeveloperId = newDeveloper.id;

        // Verify the new game is associated with the developer.
        const verifyGames = await request.get(
            `${API_URL}/games`,
            { headers }
        );

        expect(verifyGames.ok()).toBeTruthy();

        const allGames = await verifyGames.json();

        const newGame = allGames.find(
            (game) => game.title === newGameTitle
        );

        expect(newGame).toBeDefined();
        createdGameIds.push(newGame.id);

        const newResolvedId =
            newGame.developerId ??
            newGame.developer?.id;

        expect(Number(newResolvedId)).toBe(
            Number(newDeveloperId)
        );

        console.log('New developer created successfully.');
        console.log('New developer ID:', newDeveloperId);

    } finally {
        // Remove temporary games.
        for (const id of createdGameIds) {
            const response = await request.delete(
                `${API_URL}/games/${id}`,
                { headers }
            );

            console.log(
                `Cleanup game ${id}: HTTP ${response.status()}`
            );
        }

        // Developer cleanup depends on whether your backend
        // has a DELETE /api/developers/{id} endpoint.
        // If not, the newly created test developer remains.
        if (newDeveloperId !== null) {
            console.log(
                `Test developer ${newDeveloperId} remains in E2E database.`
            );
        }
    }
});
