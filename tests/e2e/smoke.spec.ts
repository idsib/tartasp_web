import { expect, test } from '@playwright/test';

/**
 * Smoke test: the app boots, renders the shell, and the PWA is complete.
 *
 * No authentication is exercised here — that requires a real Supabase
 * project. This suite runs against `vite preview` with no credentials, which
 * is exactly why it is valuable: it proves the build is self-consistent.
 */

test('home shows the landing and links to the login screen', async ({ page }) => {
	await page.goto('/');
	await expect(page).toHaveTitle(/Pastelería Manager/);
	await expect(page.getByRole('link', { name: 'Iniciar sesión' })).toBeVisible();
});

test('the health endpoint responds', async ({ request }) => {
	const response = await request.get('/api/health');
	expect(response.status()).toBe(200);

	const body = await response.json();
	expect(body).toMatchObject({ ok: true, app: 'pasteleria-manager' });
});

test('the web manifest is served with the right content type', async ({ request }) => {
	const response = await request.get('/manifest.webmanifest');
	expect(response.status()).toBe(200);
	expect(response.headers()['content-type']).toContain('application/manifest+json');

	const manifest = await response.json();
	expect(manifest.name).toBe('Pasteleria Manager');
	expect(manifest.display).toBe('standalone');
	expect(manifest.icons.length).toBeGreaterThan(0);
});

test('the service worker is registered', async ({ page }) => {
	await page.goto('/');
	const hasSW = await page.evaluate(async () => {
		if (!('serviceWorker' in navigator)) return false;
		// Registration is asynchronous and may still be in flight when the
		// page has loaded; poll briefly instead of racing it.
		for (let attempt = 0; attempt < 20; attempt++) {
			const registration = await navigator.serviceWorker.getRegistration();
			if (registration) return true;
			await new Promise((resolve) => setTimeout(resolve, 250));
		}
		return false;
	});
	expect(hasSW).toBe(true);
});
