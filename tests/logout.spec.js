import { test, expect } from '@playwright/test';

test.describe('FT-10: Logout and Session Handling', () => {

    test('should log out and clear the user session', async ({ page }) => {

        // Simulate an authenticated ADMIN session
        await page.addInitScript(() => {
            sessionStorage.setItem(
                'googleIdToken',
                'playwright-test-token'
            );
        });

        // Mock ADMIN profile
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

        // Mock games API
        await page.route('**/api/games', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify([])
            });
        });

        // Mock developers API
        await page.route('**/api/developers', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify([])
            });
        });

        // Mock ADMIN dashboard API
        await page.route('**/api/admin/dashboard', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    totalUsers: 1,
                    totalGames: 0,
                    totalDevelopers: 0,
                    averageRating: 0,
                    genreStatistics: [],
                    recentRegistrations: [],
                    recentActivities: []
                })
            });
        });

        // Open Game Manager
        await page.goto('/');

        // Verify authenticated profile
        await expect(
            page.getByText('admin@example.com')
        ).toBeVisible();

        // Verify dashboard is accessible
        await expect(
            page.getByRole('region', {
                name: 'Admin Dashboard'
            })
        ).toBeVisible();

        // Verify token exists before logout
        const tokenBeforeLogout = await page.evaluate(() =>
            sessionStorage.getItem('googleIdToken')
        );

        expect(tokenBeforeLogout).toBe('playwright-test-token');

        // Click Sign Out
        await page.getByRole('button', {
            name: 'Sign Out',
            exact: true
        }).click();

        // Verify login screen reappears
        await expect(
            page.getByRole('heading', {
                name: 'Welcome to Game Manager',
                exact: true
            })
        ).toBeVisible();

        // Verify ADMIN dashboard is hidden
        await expect(
            page.getByRole('region', {
                name: 'Admin Dashboard'
            })
        ).toHaveCount(0);

        // Verify Sign Out button disappears
        await expect(
            page.getByRole('button', {
                name: 'Sign Out',
                exact: true
            })
        ).toHaveCount(0);

        // Verify Google ID token is removed
        const tokenAfterLogout = await page.evaluate(() =>
            sessionStorage.getItem('googleIdToken')
        );

        expect(tokenAfterLogout).toBeNull();

        // Verify login options are available
        await expect(
            page.getByRole('button', {
                name: 'Sign Up',
                exact: true
            })
        ).toBeVisible();

    });

});