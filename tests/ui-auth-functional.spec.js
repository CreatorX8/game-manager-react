import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const adminToken = readFileSync(
    'playwright/.auth/e2e-token.txt',
    'utf8'
).trim();

test('ADMIN can access Game Manager UI elements', async ({ page }) => {

    // Restore the existing Google ID token before React loads.
    await page.addInitScript((token) => {
        if (window.location.origin === 'http://localhost:5173') {
            sessionStorage.setItem('googleIdToken', token);
        }
    }, adminToken);

    // Open the actual React website.
    await page.goto('/');

    // Verify the main application heading.
    await expect(
        page.getByRole('heading', {
            name: '🎮 Game Manager'
        })
    ).toBeVisible();

    // Verify that the authenticated ADMIN can sign out.
    await expect(
        page.getByRole('button', { name: 'Sign Out' })
    ).toBeVisible();

    // Verify the game form.
    await expect(page.getByLabel('Game Title')).toBeVisible();
    await expect(page.getByLabel('Genre', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Developer')).toBeVisible();
    await expect(page.getByLabel('Rating')).toBeVisible();

    // Verify the Add Game button.
    await expect(
        page.getByRole('button', { name: 'Add Game' })
    ).toBeVisible();

    // Verify search and sorting elements.
    await expect(
        page.getByPlaceholder('Search games...')
    ).toBeVisible();

    await expect(
        page.locator('.sort-select')
    ).toBeVisible();

    // Verify that the ADMIN dashboard appears.
    await expect(
        page.getByRole('region', { name: 'Admin Dashboard' })
    ).toBeVisible();

    await expect(
        page.getByText('Registered Users', { exact: true })
    ).toBeVisible();

    console.log('ADMIN UI elements verified successfully.');
});
