import { test, expect } from '@playwright/test';

test('Spring Boot rejects unauthenticated requests', async ({ request }) => {
    const response = await request.get('http://localhost:8080/api/games');

    // A protected endpoint should reject requests without a Google JWT.
    expect(response.status()).toBe(401);
});
