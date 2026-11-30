import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const API_URL = 'http://localhost:8080';

test('real PostgreSQL game update and delete', async ({ request }) => {
    const token = readFileSync(
        'playwright/.auth/e2e-token.txt',
        'utf8'
    ).trim();

    const headers = {
        Authorization: `Bearer ${token}`,
    };

    // 1. Verify ADMIN authentication.
    const userResponse = await request.get(
        `${API_URL}/api/users/me`,
        { headers }
    );

    expect(userResponse.status()).toBe(200);

    const user = await userResponse.json();
    expect(user.role).toBe('ADMIN');

    // 2. Find our E2E developer.
    const developersResponse = await request.get(
        `${API_URL}/api/developers`,
        { headers }
    );

    expect(developersResponse.status()).toBe(200);

    const developers = await developersResponse.json();
    const developer = developers.find(
        (item) => item.name === 'E2E Test Studio'
    );

    expect(developer).toBeTruthy();

    // 3. Create a fresh test game.
    const title = `E2E CRUD ${Date.now()}`;

    const createResponse = await request.post(
        `${API_URL}/api/games`,
        {
            headers,
            data: {
                title,
                genre: 'Action',
                rating: 7.5,
                developerId: developer.id,
            },
        }
    );

    expect([200, 201]).toContain(createResponse.status());

    const createdGame = await createResponse.json();
    const gameId = createdGame.id;

    console.log(`Created game ID: ${gameId}`);

    // 4. Update the game.
    const updatedTitle = `${title} Updated`;

    const updateResponse = await request.put(
        `${API_URL}/api/games/${gameId}`,
        {
            headers,
            data: {
                title: updatedTitle,
                genre: 'Adventure',
                rating: 9.2,
                developerId: developer.id,
            },
        }
    );

    expect(updateResponse.status()).toBe(200);

    // 5. Verify the updated record.
    const gamesResponse = await request.get(
        `${API_URL}/api/games`,
        { headers }
    );

    expect(gamesResponse.status()).toBe(200);

    const games = await gamesResponse.json();
    const updatedGame = games.find(
        (game) => game.id === gameId
    );

    expect(updatedGame).toBeTruthy();
    expect(updatedGame.title).toBe(updatedTitle);
    expect(updatedGame.genre).toBe('Adventure');
    expect(Number(updatedGame.rating)).toBe(9.2);

    console.log('Game update verified successfully.');

    // 6. Delete the test game.
    const deleteResponse = await request.delete(
        `${API_URL}/api/games/${gameId}`,
        { headers }
    );

    expect([200, 204]).toContain(deleteResponse.status());

    // 7. Confirm the game no longer exists.
    const finalResponse = await request.get(
        `${API_URL}/api/games`,
        { headers }
    );

    expect(finalResponse.status()).toBe(200);

    const remainingGames = await finalResponse.json();

    expect(
        remainingGames.some((game) => game.id === gameId)
    ).toBe(false);

    console.log('Game deletion verified successfully.');
});
