import { test, expect } from '@playwright/test';

test.describe('FT-04: Game Editing', () => {

    test('should edit and update an existing game', async ({ page }) => {

        // Simulate an authenticated session
        await page.addInitScript(() => {
            sessionStorage.setItem('googleIdToken', 'playwright-test-token');
        });

        // Existing game data
        let games = [
            {
                id: 101,
                title: 'Minecraft',
                genre: 'Sandbox',
                rating: 8.5,
                developerId: 1,
                developer: {
                    id: 1,
                    name: 'Mojang Studios'
                }
            }
        ];

        // Mock authenticated profile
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
                    { id: 1, name: 'Mojang Studios' }
                ])
            });
        });

        // Mock games API
        await page.route('**/api/games', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify(games)
            });
        });

        // Mock game update request
        await page.route('**/api/games/101', async (route) => {

            if (route.request().method() === 'PUT') {

                const updatedData = route.request().postDataJSON();

                games = games.map((game) =>
                    game.id === 101
                        ? {
                            ...game,
                            ...updatedData
                        }
                        : game
                );

                await route.fulfill({
                    status: 200,
                    contentType: 'application/json',
                    body: JSON.stringify(games[0])
                });

            } else {
                await route.continue();
            }
        });

        // Open Game Manager
        await page.goto('/');

        // Verify existing game appears
        await expect(
            page.getByRole('heading', {
                name: 'Minecraft',
                exact: true
            })
        ).toBeVisible();

        // Click Edit
        await page.getByRole('button', {
            name: 'Edit',
            exact: true
        }).click();

        // Verify edit form
        await expect(
            page.getByRole('heading', {
                name: 'Edit Game',
                exact: true
            })
        ).toBeVisible();

        // Verify existing title is populated
        await expect(
            page.getByLabel('Game Title')
        ).toHaveValue('Minecraft');

        // Update details
        await page.getByLabel('Game Title')
            .fill('Minecraft Updated');

        await page.getByLabel('Genre')
            .fill('Adventure');

        await page.getByLabel('Rating')
            .fill('9.2');

        // Submit update
        await page.getByRole('button', {
            name: 'Update Game',
            exact: true
        }).click();

        // Verify updated title
        await expect(
            page.getByRole('heading', {
                name: 'Minecraft Updated',
                exact: true
            })
        ).toBeVisible();

        // Verify updated genre
        await expect(
            page.getByText('Adventure', {
                exact: true
            })
        ).toBeVisible();

        // Verify updated rating
        await expect(
            page.getByText('⭐ 9.2 / 10')
        ).toBeVisible();

        // Verify form resets
        await expect(
            page.getByRole('heading', {
                name: 'Add New Game',
                exact: true
            })
        ).toBeVisible();

    });

});
