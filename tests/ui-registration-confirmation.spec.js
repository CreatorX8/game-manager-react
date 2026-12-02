import { test, expect } from '@playwright/test';

test('Registration confirmation and Home Screen button work', async ({
                                                                         page
                                                                     }) => {

    const testUser = {
        id: 999,
        fullName: 'Playwright Test User',
        firstName: 'Playwright',
        lastName: 'Test User',
        email: 'playwright@example.com',
        role: 'USER',
        avatarUrl: null
    };

    // Mock the external Google Identity Services interface.
    // This allows testing React without a real Google login.
    await page.addInitScript(() => {
        sessionStorage.removeItem('googleIdToken');

        window.google = {
            accounts: {
                id: {
                    initialize: (config) => {
                        window.__testGoogleCallback = config.callback;
                    },

                    renderButton: (element) => {
                        const button = document.createElement('button');
                        button.type = 'button';
                        button.textContent = 'Test Google Sign Up';

                        button.addEventListener('click', () => {
                            window.__testGoogleCallback?.({
                                credential: 'mock-google-credential'
                            });
                        });

                        element.appendChild(button);
                    },

                    prompt: () => {},
                    cancel: () => {},
                    disableAutoSelect: () => {}
                }
            }
        };
    });

    // Allow the Google React component's script loader to finish.
    await page.route(
        'https://accounts.google.com/gsi/client',
        async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/javascript',
                body: '// Google Identity Services mock'
            });
        }
    );

    // Simulate successful account registration.
    await page.route('**/api/users/signup', async (route) => {
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers: {
                'access-control-allow-origin': 'http://localhost:5173',
                'access-control-allow-headers':
                    'Authorization, Content-Type',
                'access-control-allow-methods': 'POST, OPTIONS'
            },
            body: JSON.stringify(testUser)
        });
    });

    // Mock profile retrieval after entering Game Manager.
    await page.route('**/api/users/me', async (route) => {
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers: {
                'access-control-allow-origin': 'http://localhost:5173'
            },
            body: JSON.stringify(testUser)
        });
    });

    // Mock game and developer lists.
    for (const endpoint of ['games', 'developers']) {
        await page.route(
            `**/api/${endpoint}`,
            async (route) => {
                await route.fulfill({
                    status: 200,
                    contentType: 'application/json',
                    headers: {
                        'access-control-allow-origin':
                            'http://localhost:5173'
                    },
                    body: JSON.stringify([])
                });
            }
        );
    }

    // Open unauthenticated Game Manager.
    await page.goto('/');

    await expect(
        page.getByRole('heading', {
            name: 'Welcome to Game Manager'
        })
    ).toBeVisible();

    // Click Sign Up.
    await page.getByRole('button', {
        name: 'Sign Up',
        exact: true
    }).click();

    await expect(
        page.getByRole('heading', {
            name: 'Google profile permission'
        })
    ).toBeVisible();

    // Accept consent.
    await page.getByRole('checkbox').check();

    // Click simulated Google Sign Up button.
    await page.getByRole('button', {
        name: 'Test Google Sign Up'
    }).first().click();

    // Verify the registration confirmation screen.
    await expect(
        page.getByRole('heading', {
            name: 'Account Created!'
        })
    ).toBeVisible();

    await expect(
        page.getByRole('region', {
            name: 'Registration successful'
        })
    ).toBeVisible();

    await expect(
        page.getByText('Playwright Test User', {
            exact: true
        })
    ).toBeVisible();

    await expect(
        page.getByText('playwright@example.com', {
            exact: true
        })
    ).toBeVisible();

    console.log('Registration confirmation displayed.');

    // Click the real Go to Home Screen button.
    await page.getByRole('button', {
        name: 'Go to Home Screen'
    }).click();

    // Verify the authenticated Game Manager appears.
    await expect(
        page.getByRole('heading', {
            name: 'Add New Game'
        })
    ).toBeVisible();

    await expect(
        page.getByRole('button', {
            name: 'Sign Out'
        })
    ).toBeVisible();

    await expect(
        page.locator('.user-role')
    ).toHaveText('USER');

    console.log('Go to Home Screen navigation passed.');

    // Verify the simulated session was established.
    const storedToken = await page.evaluate(() =>
        sessionStorage.getItem('googleIdToken')
    );

    expect(storedToken).toBe('mock-google-credential');

    console.log('Registration workflow completed successfully.');
});
