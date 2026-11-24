import { expect, test } from '@playwright/test';

const EMAIL = process.env.E2E_EMAIL ?? 'test@tartaspaola.com';
const PASSWORD = process.env.E2E_PASSWORD ?? 'TartasPaola!2026';

// Opt-in: this test signs in against the real project and writes data, so the
// default suite (which runs with placeholder credentials) skips it.
const AUTHENTICATED = process.env.E2E_AUTH === '1';
test.skip(!AUTHENTICATED, 'Needs a real Supabase project: run with E2E_AUTH=1');

test('an order can be edited and deleted', async ({ page }) => {
	page.on('dialog', (dialog) => dialog.accept());

	await page.goto('/login');
	await page.getByLabel('Email').fill(EMAIL);
	await page.getByLabel('Contraseña').fill(PASSWORD);
	await page.getByRole('button', { name: 'Iniciar sesión' }).click();
	await expect(page).toHaveURL(/\/dashboard/, { timeout: 25_000 });

	// --- Create ------------------------------------------------------------
	await page.goto('/orders/new');
	await page.getByLabel('Nombre').fill('Cliente E2E');
	await page.getByLabel('Producto').fill('Tarta E2E');
	await page.getByLabel('Cantidad').fill('2');
	await page.getByLabel('Precio ud.').fill('10');
	await page.getByRole('button', { name: 'Registrar pedido' }).click();

	await expect(page).toHaveURL(/\/orders\?created=PED-/, { timeout: 25_000 });
	const code = new URL(page.url()).searchParams.get('created') ?? '';
	expect(code).toMatch(/^PED-/);

	const orderLink = page.locator('a[href^="/orders/"]').filter({ hasText: code }).first();
	await expect(orderLink).toBeVisible({ timeout: 25_000 });
	await orderLink.click();

	await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
	const orderId = new URL(page.url()).pathname.split('/').pop() ?? '';
	await expect(page.getByText('20,00 €').first()).toBeVisible();

	// --- Edit --------------------------------------------------------------
	await page.getByRole('link', { name: 'Editar' }).click();
	await expect(page).toHaveURL(new RegExp(`/orders/${orderId}/edit$`));
	await expect(page.getByLabel('Cantidad')).toHaveValue('2');

	await page.getByLabel('Cantidad').fill('3');
	await page.getByRole('button', { name: 'Guardar cambios' }).click();

	await expect(page).toHaveURL(new RegExp(`/orders/${orderId}\\?updated=1`), { timeout: 25_000 });
	await expect(page.getByText('30,00 €').first()).toBeVisible({ timeout: 25_000 });
	await expect(page.getByText('3 × 10,00 €')).toBeVisible();

	// --- Delete ------------------------------------------------------------
	await page.getByRole('button', { name: 'Eliminar pedido' }).click();
	await expect(page).toHaveURL(new RegExp(`/orders\\?deleted=${code}`), { timeout: 25_000 });
	await expect(page.getByText(`Pedido ${code} eliminado.`)).toBeVisible({ timeout: 25_000 });

	// The deleted order is gone from the list (the confirmation banner is not a link).
	await expect(page.locator('a[href^="/orders/"]').filter({ hasText: code })).toHaveCount(0, {
		timeout: 25_000
	});

	// And the detail page says it was deleted, not that it never arrived.
	await page.goto(`/orders/${orderId}`);
	await expect(page.getByText('Este pedido está eliminado.')).toBeVisible({ timeout: 25_000 });
});
