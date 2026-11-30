import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const API_URL = 'http://localhost:8080';

test('real ADMIN activity logging records game lifecycle', async ({ request }) => {
    const token = readFileSync(
        'playwright/.auth/e2e-token.txt',
        'utf8'
    ).trim();

    const headers = {
        Authorization: `Bearer ${token}`,
    };

    // 1. Verify ADMIN authentication.
    const meResponse = await request.get(`${API_URL}/api/users/me`, {
        headers,
    });

    if (meResponse.status() === 401) {
        throw new Error(
            'Google ID token was rejected (401). Refresh your local E2E token.'
        );
    }

    expect(meResponse.status()).toBe(200);

    const me = await meResponse.json();
    expect(me.role).toBe('ADMIN');

    console.log('ADMIN authentication passed.');

    // 2. Find the existing E2E developer.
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

    // 3. Create a unique game.
    const title = `Activity E2E ${Date.now()}`;

    const createResponse = await request.post(
        `${API_URL}/api/games`,
        {
            headers,
            data: {
                title,
                genre: 'Action',
                rating: 7.0,
                developerId: developer.id,
            },
        }
    );

    expect([200, 201]).toContain(createResponse.status());

    const createdGame = await createResponse.json();
    const gameId = createdGame.id;

    console.log(`Created game ID: ${gameId}`);

    // 4. Update the game.
    const updateResponse = await request.put(
        `${API_URL}/api/games/${gameId}`,
        {
            headers,
            data: {
                title: `${title} Updated`,
                genre: 'Adventure',
                rating: 9.0,
                developerId: developer.id,
            },
        }
    );

    expect(updateResponse.status()).toBe(200);

    // 5. Delete the game.
    const deleteResponse = await request.delete(
        `${API_URL}/api/games/${gameId}`,
        { headers }
    );

    expect([200, 204]).toContain(deleteResponse.status());

    console.log('Game creation, update and deletion passed.');

    // 6. Fetch the real ADMIN dashboard.
    const dashboardResponse = await request.get(
        `${API_URL}/api/admin/dashboard`,
        { headers }
    );

    expect(dashboardResponse.status()).toBe(200);

    const dashboard = await dashboardResponse.json();

    // Print field names without exposing account information.
    console.log('Dashboard fields:', Object.keys(dashboard));

    // Inspect the activity-log property.
    const logs = dashboard.recentActivities;

    expect(
        Array.isArray(logs),
        'recentActivityLogs is missing or is not an array'
    ).toBe(true);

    const gameLogs = logs.filter(
        (log) => Number(log.entityId) === Number(gameId)
    );

    const actions = gameLogs.map((log) => log.action);

    expect(actions).toContain('GAME_CREATED');
    expect(actions).toContain('GAME_UPDATED');
    expect(actions).toContain('GAME_DELETED');

    console.log(`Verified all activity events for game ID ${gameId}`);
});
