import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const API_URL = 'http://localhost:8080';

test('real Google ADMIN token authenticates with Spring Boot', async ({ request }) => {

    // Read the Google ID token from the private local file.
    const token = readFileSync(
        'playwright/.auth/e2e-token.txt',
        'utf8'
    ).trim();

    expect(token.length).toBeGreaterThan(0);

    // Send a real authenticated request to Spring Boot.
    const response = await request.get(`${API_URL}/api/users/me`, {
        headers: {
            Authorization: `Bearer ${token}`,
        },
    });

    console.log('HTTP Status:', response.status());

    // Verify that Spring Boot accepts the Google ID token.
    expect(response.status()).toBe(200);

    const user = await response.json();

    // Verify that Spring Boot recognizes ADMIN permissions.
    expect(user.role).toBe('ADMIN');

    console.log('Real ADMIN authentication successful!');
});
