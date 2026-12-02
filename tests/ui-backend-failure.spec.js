import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const API_URL = 'http://localhost:8080/api';

test('Game Manager handles backend failure during game creation', async ({
                                                                             page,
                                                                             request
                                                                         }) => {
    const token = readFileSync(
        'playwright/.auth/e2e-token.txt',
        'utf8'
    ).trim();

    const headers = {
        Authorization: `Bearer ${token}`
    };

    const gameTitle = `UI Backend Failure ${Date.now()}`;
    let interceptedRequests = 0;

    // TEST A: Verify ADMIN authentication.
    const authResponse = await request.get(
        `${API_URL}/users/me`,
        { headers }
    );

    expect(authResponse.status()).toBe(200);

    const currentUser = await authResponse.json();
    expect(currentUser.role).toBe('ADMIN');

    console.log('ADMIN authentication verified.');

    // Get an existing developer.
    const developerResponse = await request.get(
        `${API_URL}/developers`,
        { headers }
    );

    expect(developerResponse.ok()).toBeTruthy();

    const developers = await developerResponse.json();
    expect(developers.length).toBeGreaterThan(0);

    // Restore ADMIN authentication.
    await page.addInitScript((idToken) => {
        if (window.location.origin === 'http://localhost:5173') {
            sessionStorage.setItem('googleIdToken', idToken);
        }
    }, token);

    // TEST B: Simulate backend failure for game creation.
    await page.route('**/api/games', async (route) => {
        const req = route.request();

        // Only intercept POST. Normal GET requests work.
        if (req.method() !== 'POST') {
            await route.continue();
            return;
        }

        interceptedRequests++;

        await route.fulfill({
            status: 500,
            contentType: 'application/json',
            headers: {
                'access-control-allow-origin':
                    'http://localhost:5173'
            },
            body: JSON.stringify({
                timestamp: new Date().toISOString(),
                status: 500,
                error: 'Internal Server Error',
                message: 'Simulated backend failure',
                path: '/api/games'
            })
        });
    });

    await page.goto('/');

    // Verify Game Manager loads successfully.
    await expect(
        page.getByRole('button', {
            name: 'Sign Out'
        })
    ).toBeVisible();

    await expect(
        page.getByRole('heading', {
            name: 'Add New Game'
        })
    ).toBeVisible();

    console.log('Game Manager loaded successfully.');

    // TEST C: Fill the game creation form.
    await page.getByLabel('Game Title')
        .fill(gameTitle);

    await page.getByLabel('Genre', {
        exact: true
    }).fill('Action');

    await page.getByLabel('Developer')
        .fill(developers[0].name);

    await page.getByLabel('Rating')
        .fill('8.5');

    // TEST D: Submit and intercept the HTTP 500 response.
    const [failedResponse] = await Promise.all([
        page.waitForResponse(response =>
            response.url() === `${API_URL}/games` &&
            response.request().method() === 'POST'
        ),

        page.getByRole('button', {
            name: 'Add Game'
        }).click()
    ]);

    expect(failedResponse.status()).toBe(500);
    expect(interceptedRequests).toBe(1);

    console.log('HTTP 500 backend failure simulated.');

    // TEST E: Verify React displays an error.
    const errorMessage = page.locator('.error-message');

    await expect(errorMessage).toBeVisible({
        timeout: 10000
    });

    const errorText = (await errorMessage.innerText()).trim();

    expect(errorText.length).toBeGreaterThan(0);

    console.log('React displayed error:', errorText);

    // TEST F: Verify the failed game was not created.
    const gamesResponse = await request.get(
        `${API_URL}/games`,
        { headers }
    );

    expect(gamesResponse.ok()).toBeTruthy();

    const games = await gamesResponse.json();

    const failedGame = games.find(
        game => game.title === gameTitle
    );

    expect(failedGame).toBeUndefined();

    console.log('No invalid game was saved to PostgreSQL.');

    // TEST G: Verify the application remains usable.
    await expect(
        page.getByRole('heading', {
            name: 'Add New Game'
        })
    ).toBeVisible();

    await expect(
        page.getByRole('button', {
            name: 'Add Game'
        })
    ).toBeVisible();

    await expect(
        page.getByRole('button', {
            name: 'Sign Out'
        })
    ).toBeVisible();

    console.log('Game Manager remains functional after failure.');
});
