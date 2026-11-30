
import { test, expect } from '@playwright/test';

test.describe('FT-03: Game Creation', () => {

    test('should create and display a new game', async ({ page }) => {

        // Simulate an existing login session
        await page.addInitScript(() => {
            sessionStorage.setItem('googleIdToken', 'playwright-test-token');
        });

        // Test data
        const games = [];

        // Mock authenticated USER profile
        await page.route('**/api/users/me', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    id: 1,
                    fullName: 'Playwright Tester',
                    email: 'tester@example.com',
                    role: 'USER'
                })
            });
        });

        // Mock developers API
        await page.route('**/api/developers', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify([
                    { id: 1, name: 'Riot Games' }
                ])
            });
        });

        // Mock game API
        await page.route('**/api/games', async (route) => {

            if (route.request().method() === 'POST') {

                const requestBody = route.request().postDataJSON();

                const newGame = {
                    id: 101,
                    ...requestBody,
                    developer: {
                        id: 1,
                        name: 'Riot Games'
                    }
                };

                games.push(newGame);

                await route.fulfill({
                    status: 200,
                    contentType: 'application/json',
                    body: JSON.stringify(newGame)
                });

            } else {

                await route.fulfill({
                    status: 200,
                    contentType: 'application/json',
                    body: JSON.stringify(games)
                });
            }
        });

        // Open Game Manager
        await page.goto('/');

        // Verify form appears
        await expect(
            page.getByRole('heading', {
                name: 'Add New Game'
            })
        ).toBeVisible();

        // Fill in game information
        await page.getByLabel('Game Title').fill('Playwright Test Game');

        await page.getByLabel('Genre').fill('Action');

        await page.getByLabel('Developer').fill('Riot Games');

        await page.getByLabel('Rating').fill('9.5');

        // Submit game
        await page.getByRole('button', {
            name: 'Add Game'
        }).click();

        // Verify newly created game appears
        await expect(
            page.getByRole('heading', {
                name: 'Playwright Test Game'
            })
        ).toBeVisible();

        // Verify rating
        await expect(
            page.getByText('⭐ 9.5 / 10')
        ).toBeVisible();

    });

});
