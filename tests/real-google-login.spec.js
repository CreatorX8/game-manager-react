
import { test, expect } from '@playwright/test';

test('real Google authentication connects to Spring Boot', async ({ page }) => {
    test.setTimeout(180000);

    await page.goto('http://localhost:5173');

    console.log('React application opened successfully.');

    // Pause to allow manual Google login.
    await page.pause();

    console.log('Playwright resumed after login.');

    // Check that the browser page is still open.
    expect(page.isClosed()).toBe(false);

    // Wait until the Google ID token is available.
    await expect.poll(
        async () => {
            return await page.evaluate(() =>
                Boolean(sessionStorage.getItem('googleIdToken'))
            );
        },
        {
            message: 'Waiting for Google authentication',
            timeout: 30000,
        }
    ).toBe(true);

    // Test the real Spring Boot API.
    const result = await page.evaluate(async () => {
        const token = sessionStorage.getItem('googleIdToken');

        const response = await fetch('http://localhost:8080/api/users/me', {
            headers: {
                Authorization: `Bearer ${token}`,
            },
        });

        return {
            status: response.status,
            data: response.ok ? await response.json() : null,
        };
    });

    expect(result.status).toBe(200);
    expect(result.data).toBeTruthy();
    expect(result.data.role).toBe('ADMIN');

    console.log('Real Google ADMIN authentication passed!');
});
