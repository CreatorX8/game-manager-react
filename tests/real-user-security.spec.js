import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const API_URL = 'http://localhost:8080';

test('real USER account permissions are enforced', async ({ request }) => {
    const token = readFileSync(
        'playwright/.auth/e2e-user-token.txt',
        'utf8'
    ).trim();

    const headers = {
        Authorization: `Bearer ${token}`,
    };

    // 1. Verify the token belongs to a registered USER.
    const meResponse = await request.get(
        `${API_URL}/api/users/me`,
        { headers }
    );

    expect(meResponse.status()).toBe(200);

    const me = await meResponse.json();
    expect(me.role).toBe('USER');

    console.log('USER authentication passed.');

    // 2. USER should be allowed to view games.
    const gamesResponse = await request.get(
        `${API_URL}/api/games`,
        { headers }
    );

    expect(gamesResponse.status()).toBe(200);
    expect(Array.isArray(await gamesResponse.json())).toBe(true);

    console.log('USER can view games.');

    // 3. USER must not access the ADMIN dashboard.
    const dashboardResponse = await request.get(
        `${API_URL}/api/admin/dashboard`,
        { headers }
    );

    expect(dashboardResponse.status()).toBe(403);

    console.log('USER correctly blocked from ADMIN dashboard.');

    // 4. USER must not be allowed to delete games.
    // A deliberately nonexistent ID avoids modifying real records.
    const deleteResponse = await request.delete(
        `${API_URL}/api/games/999999999`,
        { headers }
    );

    expect(deleteResponse.status()).toBe(403);

    console.log('USER correctly blocked from deleting games.');
});
