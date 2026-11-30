
import { test, expect } from '@playwright/test';

test.describe('FT-01: Game Manager Login Page', () => {

    test('should display the login page correctly', async ({ page }) => {

        // Open Game Manager
        await page.goto('/');

        // Verify application title
        await expect(
            page.getByRole('heading', {
                name: '🎮 Game Manager',
                exact: true
            })
        ).toBeVisible();

        // Verify login screen
        await expect(
            page.getByRole('heading', {
                name: 'Welcome to Game Manager'
            })
        ).toBeVisible();

        // Verify Sign Up button
        await expect(
            page.getByRole('button', { name: 'Sign Up' })
        ).toBeVisible();

        // Verify existing-account login section
        await expect(
            page.getByText('Already have an account? Login below.')
        ).toBeVisible();

    });

});
