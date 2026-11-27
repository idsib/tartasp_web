import { expect, test } from '@playwright/test';

const EMAIL = process.env.E2E_EMAIL ?? 'test@tartaspaola.com';
const PASSWORD = process.env.E2E_PASSWORD ?? 'TartasPaola!2026';

// Opt-in: signs in against the real project.
const AUTHENTICATED = process.env.E2E_AUTH === '1';
test.skip(!AUTHENTICATED, 'Needs a real Supabase project: run with E2E_AUTH=1');

test('the top bar can close the session', async ({ page }) => {
	await page.goto('/login');
	await page.getByLabel('Email').fill(EMAIL);
	await page.getByLabel('Contraseña').fill(PASSWORD);
	await page.getByRole('button', { name: 'Iniciar sesión' }).click();
	await expect(page).toHaveURL(/\/dashboard/, { timeout: 25_000 });

	// A returning user with valid cookies skips the form: both the landing
	// and the login page redirect server-side, before anything is rendered.
	await page.goto('/login');
	await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
	await page.goto('/');
	await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });

	await page.getByRole('button', { name: 'Cerrar sesión' }).click();

	await expect(page).toHaveURL(/\/login/, { timeout: 25_000 });

	// The session is really gone: protected screens bounce back to login.
	await page.goto('/dashboard');
	await expect(page).toHaveURL(/\/login/, { timeout: 25_000 });
});
