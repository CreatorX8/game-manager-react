import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const API_URL = 'http://localhost:8080';

test('real game creation and retrieval using PostgreSQL', async ({ request }) => {
    const token = readFileSync(
        'playwright/.auth/e2e-token.txt',
        'utf8'
    ).trim();

    const headers = {
        Authorization: `Bearer ${token}`,
    };

    // 1. Verify the authenticated ADMIN account.
    const userResponse = await request.get(`${API_URL}/api/users/me`, {
        headers,
    });

    expect(userResponse.status()).toBe(200);

    const user = await userResponse.json();
    expect(user.role).toBe('ADMIN');

    // 2. Retrieve developers from the REAL backend.
    const developersResponse = await request.get(
        `${API_URL}/api/developers`,
        { headers }
    );

    expect(developersResponse.status()).toBe(200);

    const developers = await developersResponse.json();
    const developer = developers.find(
        (item) => item.name === 'E2E Test Studio'
    );

    expect(
        developer,
        'Create E2E Test Studio in the testing database first'
    ).toBeTruthy();

    // 3. Create a test game with a unique title.
    const title = `Playwright Game ${Date.now()}`;

    const createResponse = await request.post(
        `${API_URL}/api/games`,
        {
            headers,
            data: {
                title,
                genre: 'Action',
                rating: 8.5,
                developerId: developer.id,
            },
        }
    );

    expect(createResponse.status()).toBe(200);

    const createdGame = await createResponse.json();

    expect(createdGame.title).toBe(title);
    expect(createdGame.id).toBeTruthy();

    // 4. Retrieve all games and find the newly created record.
    const gamesResponse = await request.get(
        `${API_URL}/api/games`,
        { headers }
    );

    expect(gamesResponse.status()).toBe(200);

    const games = await gamesResponse.json();

    const savedGame = games.find(
        (game) => game.id === createdGame.id
    );

    expect(savedGame).toBeTruthy();
    expect(savedGame.title).toBe(title);
    expect(Number(savedGame.rating)).toBe(8.5);

    console.log(`Game created and retrieved successfully: ${title}`);
    console.log(`PostgreSQL game ID: ${createdGame.id}`);
});
