import { test, expect } from '@playwright/test';

test('Login page displays correctly and Sign Up navigation works', async ({
                                                                              page
                                                                          }) => {

    // Start with an unauthenticated browser session.
    await page.goto('/');

    await page.evaluate(() => {
        sessionStorage.removeItem('googleIdToken');
    });

    await page.reload();

    // TEST A: Verify the main application heading.
    await expect(
        page.getByRole('heading', {
            name: '🎮 Game Manager'
        })
    ).toBeVisible();

    // TEST B: Verify the welcome message.
    await expect(
        page.getByRole('heading', {
            name: 'Welcome to Game Manager'
        })
    ).toBeVisible();

    // TEST C: Verify the Sign Up button.
    const signUpButton = page.getByRole('button', {
        name: 'Sign Up',
        exact: true
    });

    await expect(signUpButton).toBeVisible();
    await expect(signUpButton).toBeEnabled();

    console.log('Login page elements verified.');

    // TEST D: Verify Google Login interface.
    // GoogleLogin is rendered inside Google's iframe.

    const googleLogin = page.locator(
        'iframe[title="Sign in with Google Button"]'
    );

// Verify that the Google Login iframe was created.
    await expect(googleLogin.first()).toBeAttached({
        timeout: 15000
    });

    console.log('Google Login component loaded.');

    console.log('Google Login component displayed.');

    // TEST E: Click the actual Sign Up button.
    await signUpButton.click();

    // Verify registration permission page appears.
    await expect(
        page.getByRole('heading', {
            name: 'Google profile permission'
        })
    ).toBeVisible();

    console.log('Sign Up navigation passed.');

    // TEST F: Click Back to Login.
    await page.getByRole('button', {
        name: /Back to login/i
    }).click();

    // Verify welcome page returns.
    await expect(
        page.getByRole('heading', {
            name: 'Welcome to Game Manager'
        })
    ).toBeVisible();

    console.log('Back to Login navigation passed.');

    // Verify authenticated controls remain hidden.
    await expect(
        page.getByRole('button', {
            name: 'Sign Out'
        })
    ).toHaveCount(0);

    await expect(
        page.getByRole('heading', {
            name: 'Add New Game'
        })
    ).toHaveCount(0);

    console.log('Unauthenticated UI restrictions verified.');
});
