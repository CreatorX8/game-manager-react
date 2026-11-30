import { test, expect} from '@playwright/test';

test.describe('FT-08: Admin Dashboard' , () => {

    test('should display dashboard statistics and refresh correctly' , async ({page}) => {

        //Stimulate an authenticated ADMIN session
        await page.addInitScript(() => {
            sessionStorage.setItem('googleIdToken')
        });

        //Mock ADMIN profile
        await page.route('**/api/users/me', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    id: 1,
                    fullName: 'Playwright Admin',
                    email: 'admin@example.com',
                    role: 'ADMIN'
                })
            })
        })
    })
}
)