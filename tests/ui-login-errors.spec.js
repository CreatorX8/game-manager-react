import { test, expect } from '@playwright/test';

const API_URL = '**/api/users/me';

async function simulateAuthentication(page, status) {
    // Simulate an authentication response from Spring Boot.
    await page.route(API_URL, async (route) => {
        await route.fulfill({
            status,
            contentType: 'application/json',
            headers: {
                'access-control-allow-origin': 'http://localhost:5173'
            },
            body: JSON.stringify({
                message: status === 401
                    ? 'Invalid or expired token'
                    : 'User account not found'
            })
        });
    });

    // Insert a dummy token before React initializes.
    await page.addInitScript(() => {
        sessionStorage.setItem(
            'googleIdToken',
            'invalid-test-token'
        );
    });
}

test('Expired Google token returns user to Login page', async ({
                                                                   page
                                                               }) => {

    // Simulate HTTP 401 Unauthorized.
    await simulateAuthentication(page, 401);

    await page.goto('/');

    // Verify session expiry message.
    await expect(
        page.getByRole('alert')
    ).toContainText(
        'Your session has expired. Please log in again.'
    );

    // Verify Login page appears.
    await expect(
        page.getByRole('heading', {
            name: 'Welcome to Game Manager'
        })
    ).toBeVisible();

    // Authenticated controls must disappear.
    await expect(
        page.getByRole('button', {
            name: 'Sign Out'
        })
    ).toHaveCount(0);

    await expect(
        page.getByRole('region', {
            name: 'Admin Dashboard'
        })
    ).toHaveCount(0);

    // Verify invalid token is removed.
    const storedToken = await page.evaluate(() =>
        sessionStorage.getItem('googleIdToken')
    );

    expect(storedToken).toBeNull();

    console.log('Expired JWT handling passed.');
});

test('Unregistered account is directed to Sign Up', async ({
                                                               page
                                                           }) => {

    // Simulate HTTP 404 Not Found.
    await simulateAuthentication(page, 404);

    await page.goto('/');

    // Verify registration-required message.
    await expect(
        page.getByRole('alert')
    ).toContainText(
        'No registered account found. Please sign up first.'
    );

    // Verify Login page remains available.
    await expect(
        page.getByRole('heading', {
            name: 'Welcome to Game Manager'
        })
    ).toBeVisible();

    // Verify Sign Up button is available.
    const signUpButton = page.getByRole('button', {
        name: 'Sign Up',
        exact: true
    });

    await expect(signUpButton).toBeVisible();

    // Click the actual Sign Up button.
    await signUpButton.click();

    // Verify navigation to registration consent.
    await expect(
        page.getByRole('heading', {
            name: 'Google profile permission'
        })
    ).toBeVisible();

    console.log('Unregistered account handling passed.');
});
