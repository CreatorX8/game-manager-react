
import { test, expect } from '@playwright/test';

test.describe('FT-06: Game Sorting', () => {

    test('should sort games by title, genre and rating', async ({ page }) => {

        // Simulate an authenticated USER session
        await page.addInitScript(() => {
            sessionStorage.setItem('googleIdToken', 'playwright-test-token');
        });

        // Mock USER profile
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
                    { id: 2, name: 'Riot Games' },
                    { id: 3, name: 'Re-Logic' }
                ])
            });
        });

        // Mock games API
        await page.route('**/api/games', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify([
                    { id: 101, title: 'Valorant', genre: 'Shooter', rating: 8.5, developerId: 2 },
                    { id: 102, title: 'Minecraft', genre: 'Sandbox', rating: 9.0, developerId: 1 },
                    { id: 103, title: 'Terraria', genre: 'Adventure', rating: 9.5, developerId: 3 }
                ])
            });
        });

        // Open Game Manager
        await page.goto('/');

        const sortSelect = page.locator('.sort-select');
        const gameTitles = page.locator('.game-card h3');

        // Verify all games load
        await expect(gameTitles).toHaveCount(3);

        // 1. Sort by Title (A-Z)
        await sortSelect.selectOption('title');

        await expect(gameTitles).toHaveText([
            'Minecraft',
            'Terraria',
            'Valorant'
        ]);

        // 2. Sort by Genre (A-Z)
        await sortSelect.selectOption('genre');

        await expect(gameTitles).toHaveText([
            'Terraria',
            'Minecraft',
            'Valorant'
        ]);

        // 3. Sort by Highest Rating
        await sortSelect.selectOption('rating-high');

        await expect(gameTitles).toHaveText([
            'Terraria',
            'Minecraft',
            'Valorant'
        ]);

        // 4. Sort by Lowest Rating
        await sortSelect.selectOption('rating-low');

        await expect(gameTitles).toHaveText([
            'Valorant',
            'Minecraft',
            'Terraria'
        ]);

    });

});
