
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const API_URL = 'http://localhost:8080/api';

test('ADMIN can logout through React UI', async ({
                                                     page,
                                                     request
                                                 }) => {

    const token = readFileSync(
        'playwright/.auth/e2e-token.txt',
        'utf8'
    ).trim();

    // Verify the Google token before opening React.
    const response = await request.get(
        `${API_URL}/users/me`,
        {
            headers: {
                Authorization: `Bearer ${token}`
            }
        }
    );

    console.log('ADMIN authentication HTTP:', response.status());

    expect(
        response.status(),
        'ADMIN token is expired or invalid'
    ).toBe(200);

    const user = await response.json();
    expect(user.role).toBe('ADMIN');

    // Restore sessionStorage before React initializes.
    await page.addInitScript((idToken) => {
        if (window.location.origin === 'http://localhost:5173') {
            sessionStorage.setItem('googleIdToken', idToken);
        }
    }, token);

    await page.goto('/');

    // Verify authenticated ADMIN interface.
    await expect(
        page.getByRole('button', { name: 'Sign Out' })
    ).toBeVisible({ timeout: 10000 });

    await expect(
        page.getByRole('region', {
            name: 'Admin Dashboard'
        })
    ).toBeVisible();

    console.log('ADMIN authenticated successfully.');

    // Click the actual Logout button.
    await page.getByRole('button', {
        name: 'Sign Out'
    }).click();

    // Verify login page appears.
    await expect(
        page.getByRole('heading', {
            name: 'Welcome to Game Manager'
        })
    ).toBeVisible();

    // Verify authenticated elements disappear.
    await expect(
        page.getByRole('button', { name: 'Sign Out' })
    ).toHaveCount(0);

    await expect(
        page.getByRole('region', {
            name: 'Admin Dashboard'
        })
    ).toHaveCount(0);

    // Verify browser token was removed.
    const storedToken = await page.evaluate(() =>
        sessionStorage.getItem('googleIdToken')
    );

    expect(storedToken).toBeNull();

    console.log('Logout completed and session cleared.');
});
