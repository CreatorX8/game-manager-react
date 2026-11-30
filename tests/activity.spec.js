import { test, expect } from '@playwright/test';

test.describe('FT-09: Activity Logging', () => {

    test('should update Recent Activity after creating a game', async ({ page }) => {

        // Simulate an ADMIN session
        await page.addInitScript(() => {
            sessionStorage.setItem('googleIdToken', 'playwright-test-token');
        });

        let games = [];
        let activities = [];
        let dashboardRequests = 0;
        let createdGameRequest = null;

        // Mock authenticated ADMIN profile
        await page.route('**/api/users/me', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    id: 1,
                    fullName: 'Playwright Admin',
                    email: 'admin@example.com',
                    role: 'ADMIN'
                })
            });
        });

        // Mock developers
        await page.route('**/api/developers', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify([
                    { id: 1, name: 'Riot Games' }
                ])
            });
        });

        // Mock games API
        await page.route('**/api/games', async (route) => {

            if (route.request().method() === 'POST') {
                createdGameRequest = route.request().postDataJSON();

                const newGame = {
                    ...createdGameRequest,
                    id: 101,
                    developer: { id: 1, name: 'Riot Games' }
                };

                games.push(newGame);

                // Simulate backend activity logging
                activities.unshift({
                    id: 1,
                    action: 'GAME_CREATED',
                    performedBy: 'admin@example.com',
                    entityType: 'GAME',
                    entityId: 101,
                    createdAt: '2026-11-19T08:00:00Z'
                });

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

        // Mock dashboard API
        await page.route('**/api/admin/dashboard', async (route) => {
            dashboardRequests++;

            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    totalUsers: 2,
                    totalGames: games.length,
                    totalDevelopers: 1,
                    averageRating: games.length ? 9.5 : 0,
                    genreStatistics: games.length
                        ? [{ genre: 'Action', totalGames: games.length }]
                        : [],
                    recentRegistrations: [],
                    recentActivities: activities
                })
            });
        });

        // Open Game Manager
        await page.goto('/');

        const dashboard = page.getByRole('region', {
            name: 'Admin Dashboard'
        });

        await expect(dashboard).toBeVisible();

        const activitySection = dashboard.locator('.gm-recent-activity');

        // Verify no activity initially exists
        await expect(
            activitySection.getByText('No activities have been recorded yet.')
        ).toBeVisible();

        const initialDashboardRequests = dashboardRequests;

        // Fill in the Add New Game form
        await page.getByLabel('Game Title')
            .fill('Playwright Activity Test');

        await page.getByLabel('Genre')
            .fill('Action');

        await page.getByLabel('Developer')
            .fill('Riot Games');

        await page.getByLabel('Rating')
            .fill('9.5');

        // Submit game
        await page.getByRole('button', {
            name: 'Add Game',
            exact: true
        }).click();

        // Verify game creation
        await expect(
            page.getByRole('heading', {
                name: 'Playwright Activity Test',
                exact: true
            })
        ).toBeVisible();

        // Verify the POST request contents
        expect(createdGameRequest).toMatchObject({
            title: 'Playwright Activity Test',
            genre: 'Action',
            rating: 9.5,
            developerId: 1
        });

        // Verify activity appears in the dashboard
        const activityRow = activitySection.locator('tbody tr')
            .filter({ hasText: 'Game Created' });

        await expect(activityRow).toBeVisible();

        await expect(activityRow).toContainText('admin@example.com');
        await expect(activityRow).toContainText('GAME #101');

        // Verify the dashboard was refreshed
        expect(dashboardRequests).toBeGreaterThan(initialDashboardRequests);

        // Verify updated dashboard total
        await expect(
            dashboard.getByText('1', { exact: true }).first()
        ).toBeVisible();

    });

});