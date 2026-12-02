import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const API_URL = 'http://localhost:8080/api';

test('ADMIN can cancel editing without saving changes', async ({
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

    const originalTitle = `UI Cancel Edit ${Date.now()}`;
    const unsavedTitle = `${originalTitle} UNSAVED`;
    let gameId = null;
    let updateRequests = 0;

    try {
        // Retrieve an existing developer.
        const developerResponse = await request.get(
            `${API_URL}/developers`,
            { headers }
        );

        expect(developerResponse.status()).toBe(200);

        const developers = await developerResponse.json();
        expect(developers.length).toBeGreaterThan(0);

        // Create temporary game data through the API.
        const createResponse = await request.post(
            `${API_URL}/games`,
            {
                headers,
                data: {
                    title: originalTitle,
                    genre: 'Action',
                    rating: 7.5,
                    developerId: developers[0].id
                }
            }
        );

        expect(createResponse.ok()).toBeTruthy();

        const createdGame = await createResponse.json();
        gameId = createdGame.id;

        // Restore ADMIN authentication before React loads.
        await page.addInitScript((idToken) => {
            if (window.location.origin === 'http://localhost:5173') {
                sessionStorage.setItem('googleIdToken', idToken);
            }
        }, token);

        // Track update requests from the browser.
        page.on('request', (req) => {
            if (
                req.method() === 'PUT' &&
                req.url() === `${API_URL}/games/${gameId}`
            ) {
                updateRequests++;
            }
        });

        await page.goto('/');

        await expect(
            page.getByRole('button', { name: 'Sign Out' })
        ).toBeVisible();

        // Search for our temporary game.
        await page.getByPlaceholder('Search games...')
            .fill(originalTitle);

        const gameCard = page.locator('.game-card')
            .filter({ hasText: originalTitle });

        await expect(gameCard).toBeVisible();

        // TEST A: Click Edit.
        await gameCard.getByRole('button', {
            name: 'Edit'
        }).click();

        await expect(
            page.getByRole('heading', { name: 'Edit Game' })
        ).toBeVisible();

        await expect(
            page.getByLabel('Game Title')
        ).toHaveValue(originalTitle);

        console.log('Edit mode activated successfully.');

        // TEST B: Modify form fields without saving.
        await page.getByLabel('Game Title')
            .fill(unsavedTitle);

        await page.getByLabel('Genre', { exact: true })
            .fill('Strategy');

        await page.getByLabel('Rating')
            .fill('9.5');

        // TEST C: Click the actual Cancel button.
        await page.getByRole('button', {
            name: 'Cancel',
            exact: true
        }).click();

        // Verify the form returns to Add Game mode.
        await expect(
            page.getByRole('heading', { name: 'Add New Game' })
        ).toBeVisible();

        await expect(
            page.getByRole('button', { name: 'Add Game' })
        ).toBeVisible();

        // Verify form inputs have been cleared.
        await expect(page.getByLabel('Game Title')).toBeEmpty();
        await expect(
            page.getByLabel('Genre', { exact: true })
        ).toBeEmpty();
        await expect(page.getByLabel('Developer')).toBeEmpty();
        await expect(page.getByLabel('Rating')).toBeEmpty();

        // Verify no update request was sent.
        expect(updateRequests).toBe(0);

        console.log('Cancel button restored Add Game mode.');

        // TEST D: Verify original game remains unchanged.
        const verifyResponse = await request.get(
            `${API_URL}/games`,
            { headers }
        );

        expect(verifyResponse.ok()).toBeTruthy();

        const games = await verifyResponse.json();
        const savedGame = games.find(
            (game) => game.id === gameId
        );

        expect(savedGame).toBeDefined();
        expect(savedGame.title).toBe(originalTitle);
        expect(savedGame.genre).toBe('Action');
        expect(Number(savedGame.rating)).toBe(7.5);

        console.log('No database changes were saved.');

    } finally {
        // Remove the temporary test game.
        if (gameId !== null) {
            const cleanupResponse = await request.delete(
                `${API_URL}/games/${gameId}`,
                { headers }
            );

            expect(cleanupResponse.ok()).toBeTruthy();

            console.log('Test game cleaned up:', gameId);
        }
    }
});
