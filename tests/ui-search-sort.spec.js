import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const API_URL = 'http://localhost:8080/api';

test('ADMIN can search and sort games through React UI', async ({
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

    const prefix = `UI Sort ${Date.now()}`;

    const testGames = [
        {
            title: `${prefix} Alpha`,
            genre: 'RPG',
            rating: 7.0
        },
        {
            title: `${prefix} Bravo`,
            genre: 'Action',
            rating: 9.5
        },
        {
            title: `${prefix} Charlie`,
            genre: 'Strategy',
            rating: 8.0
        }
    ];

    const createdIds = [];

    try {
        // Get an existing developer.
        const developerResponse = await request.get(
            `${API_URL}/developers`,
            { headers }
        );

        expect(developerResponse.status()).toBe(200);

        const developers = await developerResponse.json();
        expect(developers.length).toBeGreaterThan(0);

        // Create three test records.
        for (const game of testGames) {
            const response = await request.post(
                `${API_URL}/games`,
                {
                    headers,
                    data: {
                        ...game,
                        developerId: developers[0].id
                    }
                }
            );

            expect(response.ok()).toBeTruthy();

            const created = await response.json();
            createdIds.push(created.id);
        }

        // Restore ADMIN authentication.
        await page.addInitScript((idToken) => {
            if (window.location.origin === 'http://localhost:5173') {
                sessionStorage.setItem('googleIdToken', idToken);
            }
        }, token);

        await page.goto('/');

        await expect(
            page.getByRole('button', { name: 'Sign Out' })
        ).toBeVisible();

        const search = page.getByPlaceholder('Search games...');
        const sort = page.locator('.sort-select');
        const cards = page.locator('.game-card');

        // Wait until all test records are loaded.
        await expect(
            page.locator('.game-card').filter({
                hasText: testGames[2].title
            })
        ).toBeVisible();

        // TEST A: Search for one specific game.
        await search.fill(testGames[1].title);

        await expect(cards).toHaveCount(1);
        await expect(cards.first()).toContainText(
            testGames[1].title
        );

        console.log('Search filtering passed.');

        // Show only our three test games.
        await search.fill(prefix);
        await expect(cards).toHaveCount(3);

        // TEST B: Sort by title.
        await sort.selectOption('title');

        await expect(
            cards.locator('h3')
        ).toHaveText([
            testGames[0].title,
            testGames[1].title,
            testGames[2].title
        ]);

        console.log('Title sorting passed.');

        // TEST C: Sort by highest rating.
        await sort.selectOption('rating-high');

        await expect(
            cards.locator('h3')
        ).toHaveText([
            testGames[1].title,
            testGames[2].title,
            testGames[0].title
        ]);

        console.log('Highest rating sorting passed.');

        // TEST D: Sort by lowest rating.
        await sort.selectOption('rating-low');

        await expect(
            cards.locator('h3')
        ).toHaveText([
            testGames[0].title,
            testGames[2].title,
            testGames[1].title
        ]);

        console.log('Lowest rating sorting passed.');

        // TEST E: Sort by genre alphabetically.
        await sort.selectOption('genre');

        await expect(
            cards.locator('h3')
        ).toHaveText([
            testGames[1].title, // Action
            testGames[0].title, // RPG
            testGames[2].title  // Strategy
        ]);

        console.log('Genre sorting passed.');

        // TEST F: No matching results.
        await search.fill(`${prefix} Nonexistent`);

        await expect(cards).toHaveCount(0);

        await expect(
            page.getByRole('heading', {
                name: 'No matching games'
            })
        ).toBeVisible();

        console.log('No-results handling passed.');

    } finally {
        // Remove only records created by this test.
        for (const id of createdIds) {
            const response = await request.delete(
                `${API_URL}/games/${id}`,
                { headers }
            );

            console.log(
                `Cleanup game ${id}: HTTP ${response.status()}`
            );
        }
    }
});
