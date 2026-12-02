import { test, expect } from '@playwright/test';

test('Sign Up consent checkbox controls Google registration', async ({
                                                                         page
                                                                     }) => {

    // Open Game Manager without authentication.
    await page.goto('/');

    await page.evaluate(() => {
        sessionStorage.removeItem('googleIdToken');
    });

    await page.reload();

    // Verify the login page appears.
    await expect(
        page.getByRole('heading', {
            name: 'Welcome to Game Manager'
        })
    ).toBeVisible();

    // TEST A: Click the Sign Up button.
    await page.getByRole('button', {
        name: 'Sign Up',
        exact: true
    }).click();

    // Verify the registration permission page.
    await expect(
        page.getByRole('heading', {
            name: 'Google profile permission'
        })
    ).toBeVisible();

    console.log('Sign Up page opened successfully.');

    // TEST B: Verify consent is initially unchecked.
    const consentCheckbox = page.getByRole('checkbox');

    await expect(consentCheckbox).not.toBeChecked();

    // Verify the consent-required message appears.
    await expect(
        page.getByText(
            'Accept the consent statement to continue with Google.'
        )
    ).toBeVisible();

    // Google Sign Up must not be available yet.
    const googleSignup = page.locator(
        'iframe[title="Sign up with Google Button"]'
    );

    await expect(googleSignup).toHaveCount(0);

    console.log('Google Sign Up correctly requires consent.');

    // TEST C: Accept the consent.
    await consentCheckbox.check();

    await expect(consentCheckbox).toBeChecked();

    await expect(
        page.getByText(
            'Consent accepted. Continue with Google to create your account.'
        )
    ).toBeVisible();

    // Verify the Google Sign Up iframe is attached.
    // Do not rely on the external iframe being visible.
    const signupIframe = page.locator(
        'iframe[src*="accounts.google.com/gsi/button"]'
    );

    await expect(signupIframe).toBeAttached({
        timeout: 15000
    });

    console.log('Google Sign Up enabled after consent.');

    // TEST D: Withdraw consent.
    await consentCheckbox.uncheck();

    await expect(consentCheckbox).not.toBeChecked();

    await expect(
        page.getByText(
            'Accept the consent statement to continue with Google.'
        )
    ).toBeVisible();

    await expect(signupIframe).toHaveCount(0);

    console.log('Google Sign Up removed after withdrawing consent.');

    // TEST E: Return to the Login page.
    await page.getByRole('button', {
        name: /Back to login/i
    }).click();

    await expect(
        page.getByRole('heading', {
            name: 'Welcome to Game Manager'
        })
    ).toBeVisible();

    // Verify the consent page is closed.
    await expect(
        page.getByRole('heading', {
            name: 'Google profile permission'
        })
    ).toHaveCount(0);

    console.log('Back to Login navigation passed.');
});
