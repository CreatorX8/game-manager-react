
import { test, expect } from '@playwright/test';

test.describe('FT-07: Game Deletion and Role Access', () => {

    const initialGames = [
        {
            id: 101,
            title: 'Minecraft',
            genre: 'Sandbox',
            rating: 9.0,
            developerId: 1
        },
        {
            id: 102,
            title: 'Valorant',
            genre: 'Shooter',
            rating: 8.5,
            developerId: 2
        }
    ];

    async function setupMockSession(page, role) {
        // Simulate an authenticated session
        await page.addInitScript(() => {
            sessionStorage.setItem('googleIdToken', 'playwright-test-token');
        });

        let games = [...initialGames];

        // Mock profile
        await page.route('**/api/users/me', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    id: 1,
                    fullName: 'Playwright Tester',
                    email: 'tester@example.com',
                    role
                })
            });
        });

        // Mock developers
        await page.route('**/api/developers', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify([
                    { id: 1, name: 'Mojang Studios' },
                    { id: 2, name: 'Riot Games' }
                ])
            });
        });

        // Mock games list
        await page.route('**/api/games', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify(games)
            });
        });

        // Mock deletion endpoint
        await page.route('**/api/games/101', async (route) => {
            if (route.request().method() === 'DELETE') {
                if (role !== 'ADMIN') {
                    await route.fulfill({
                        status: 403,
                        body: 'Forbidden'
                    });
                    return;
                }

                games = games.filter((game) => game.id !== 101);

                await route.fulfill({
                    status: 204,
                    body: ''
                });
            } else {
                await route.fallback();
            }
        });

        // Mock ADMIN dashboard statistics
        await page.route('**/api/admin/dashboard', async (route) => {
            await route.fulfill({
                status: role === 'ADMIN' ? 200 : 403,
                contentType: 'application/json',
                body: role === 'ADMIN'
                    ? JSON.stringify({
                        totalUsers: 2,
                        totalGames: games.length,
                        totalDevelopers: 2,
                        averageRating: 8.5,
                        genreStatistics: [],
                        recentRegistrations: [],
                        recentActivities: []
                    })
                    : JSON.stringify({ error: 'Forbidden' })
            });
        });
    }

    test('ADMIN should successfully delete a game', async ({ page }) => {

        await setupMockSession(page, 'ADMIN');
        await page.goto('/');

        // Verify game exists
        await expect(
            page.getByRole('heading', {
                name: 'Minecraft',
                exact: true
            })
        ).toBeVisible();

        // Handle confirmation and success alerts
        page.on('dialog', async (dialog) => {
            await dialog.accept();
        });

        // Delete Minecraft
        const minecraftCard = page.locator('.game-card').filter({
            has: page.getByRole('heading', {
                name: 'Minecraft',
                exact: true
            })
        });

        await minecraftCard.getByRole('button', {
            name: 'Delete',
            exact: true
        }).click();

        // Verify deleted game disappears
        await expect(
            page.getByRole('heading', {
                name: 'Minecraft',
                exact: true
            })
        ).toHaveCount(0);

        // Verify remaining game
        await expect(
            page.getByRole('heading', {
                name: 'Valorant',
                exact: true
            })
        ).toBeVisible();

        await expect(page.locator('.game-card')).toHaveCount(1);
    });

    test('USER should not see Delete buttons or Admin Dashboard', async ({ page }) => {

        await setupMockSession(page, 'USER');
        await page.goto('/');

        // Wait for game list
        await expect(page.locator('.game-card')).toHaveCount(2);

        // Verify regular USER cannot see Delete buttons
        await expect(
            page.getByRole('button', {
                name: 'Delete',
                exact: true
            })
        ).toHaveCount(0);

        // Verify Admin Dashboard is hidden
        await expect(
            page.getByRole('region', {
                name: 'Admin Dashboard'
            })
        ).toHaveCount(0);

        // Verify USER can still see Edit buttons
        await expect(
            page.getByRole('button', {
                name: 'Edit',
                exact: true
            })
        ).toHaveCount(2);
    });

});
