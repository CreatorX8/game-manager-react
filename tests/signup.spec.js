import { test, expect } from '@playwright/test';

test.describe('FT-02: Signup and Registration Consent', () => {

    test('should display registration consent correctly', async ({ page }) => {

        // Open Game Manager
        await page.goto('/');

        // Open registration screen
        await page.getByRole('button', {
            name: 'Sign Up',
            exact: true
        }).click();

        // Verify permission screen appears
        await expect(
            page.getByRole('heading', {
                name: 'Google profile permission',
                exact: true
            })
        ).toBeVisible();

        // Verify checkbox is initially unchecked
        const consentCheckbox = page.getByRole('checkbox');

        await expect(consentCheckbox).not.toBeChecked();

        // Verify consent is required before registration
        const consentRequired = page.getByText(
            'Accept the consent statement to continue with Google.'
        );

        await expect(consentRequired).toBeVisible();

        // Accept registration consent
        await consentCheckbox.check();

        // Verify checkbox is now checked
        await expect(consentCheckbox).toBeChecked();

        // Verify acceptance message appears
        await expect(
            page.getByText(
                'Consent accepted. Continue with Google to create your account.'
            )
        ).toBeVisible();

        // Verify consent-required message disappears
        await expect(consentRequired).toBeHidden();

        // Return to login screen
        await page.getByRole('button', {
            name: /Back to login/i
        }).click();

        // Verify login page reappears
        await expect(
            page.getByRole('heading', {
                name: 'Welcome to Game Manager',
                exact: true
            })
        ).toBeVisible();

    });

});