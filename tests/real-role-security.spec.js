import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const API_URL = 'http://localhost:8080';

test('ADMIN dashboard rejects unauthenticated requests', async ({ request }) => {
    const response = await request.get(
        `${API_URL}/api/admin/dashboard`
    );

    expect(response.status()).toBe(401);
});

test('ADMIN account can access dashboard', async ({ request }) => {
    const token = readFileSync(
        'playwright/.auth/e2e-token.txt',
        'utf8'
    ).trim();

    const response = await request.get(
        `${API_URL}/api/admin/dashboard`,
        {
            headers: {
                Authorization: `Bearer ${token}`,
            },
        }
    );

    expect(response.status()).toBe(200);

    const dashboard = await response.json();

    expect(dashboard).toHaveProperty('totalUsers');
    expect(dashboard).toHaveProperty('totalGames');
    expect(dashboard).toHaveProperty('recentActivities');
});
