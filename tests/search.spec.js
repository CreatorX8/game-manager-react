
import { test, expect } from '@playwright/test';

test.describe('FT-05: Game Search', () => {

    test('should filter games by title and genre', async ({ page }) => {

        // Simulate a logged-in USER
        await page.addInitScript(() => {
            sessionStorage.setItem('googleIdToken', 'playwright-test-token');
        });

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
                    { id: 1, name: 'Mojang Studios' },
                    { id: 2, name: 'Riot Games' }
                ])
            });
        });

        // Mock games API
        await page.route('**/api/games', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify([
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
                        genre: 'Tactical Shooter',
                        rating: 8.5,
                        developerId: 2
                    },
                    {
                        id: 103,
                        title: 'Terraria',
                        genre: 'Sandbox',
                        rating: 9.3,
                        developerId: 1
                    }
                ])
            });
        });

        // Open Game Manager
        await page.goto('/');

        // Verify all games are initially displayed
        await expect(page.locator('.game-card')).toHaveCount(3);

        const searchInput = page.getByPlaceholder('Search games...');

        // Search by game title
        await searchInput.fill('Minecraft');

        await expect(
            page.getByRole('heading', { name: 'Minecraft', exact: true })
        ).toBeVisible();

        await expect(page.locator('.game-card')).toHaveCount(1);

        // Search by genre
        await searchInput.fill('Sandbox');

        await expect(page.locator('.game-card')).toHaveCount(2);

        await expect(
            page.getByRole('heading', { name: 'Minecraft', exact: true })
        ).toBeVisible();

        await expect(
            page.getByRole('heading', { name: 'Terraria', exact: true })
        ).toBeVisible();

        // Search should be case-insensitive
        await searchInput.fill('valorant');

        await expect(
            page.getByRole('heading', { name: 'Valorant', exact: true })
        ).toBeVisible();

        await expect(page.locator('.game-card')).toHaveCount(1);

        // Search for a nonexistent game
        await searchInput.fill('Nonexistent Game');

        await expect(
            page.getByRole('heading', {
                name: 'No matching games',
                exact: true
            })
        ).toBeVisible();

        await expect(page.locator('.game-card')).toHaveCount(0);

        // Clear search and verify all games return
        await searchInput.clear();

        await expect(page.locator('.game-card')).toHaveCount(3);

    });

});
