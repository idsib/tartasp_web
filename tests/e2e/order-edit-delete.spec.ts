import { expect, test } from '@playwright/test';

const EMAIL = process.env.E2E_EMAIL ?? 'test@tartaspaola.com';
const PASSWORD = process.env.E2E_PASSWORD ?? 'TartasPaola!2026';

// Opt-in: this test signs in against the real project and writes data, so the
// default suite (which runs with placeholder credentials) skips it.
const AUTHENTICATED = process.env.E2E_AUTH === '1';
test.skip(!AUTHENTICATED, 'Needs a real Supabase project: run with E2E_AUTH=1');

test('an order can be edited and deleted', async ({ page }) => {
	// Unique per run and per project: the two Playwright projects (desktop and
	// mobile) run in parallel against the same database.
	const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
	const customerName = `Cliente E2E ${suffix}`;
	const productName = `Tarta E2E ${suffix}`;

	// The UI must confirm in-page, never with `window.confirm`/`window.alert`.
	let browserDialogs = 0;
	page.on('dialog', async (dialog) => {
		browserDialogs += 1;
		await dialog.dismiss();
	});

	await page.goto('/login');
	await page.getByLabel('Email').fill(EMAIL);
	await page.getByLabel('Contraseña').fill(PASSWORD);
	await page.getByRole('button', { name: 'Iniciar sesión' }).click();
	await expect(page).toHaveURL(/\/dashboard/, { timeout: 25_000 });

	// --- Create ------------------------------------------------------------
	await page.goto('/orders/new');
	await page.getByLabel('Nombre').fill(customerName);
	await page.getByLabel('Producto').fill(productName);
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
	// The line shows what was typed, without needing a catalog product.
	await expect(page.getByText(productName)).toBeVisible();

	// --- Collect -----------------------------------------------------------
	// Collection happens in the order detail (the form has no payment button),
	// one click records the outstanding balance and the card settles at once
	// because it reads the payment rows already on this device.
	const payButton = page.getByRole('button', { name: 'Marcar cobrado' });
	await expect(payButton).toBeVisible({ timeout: 25_000 });
	await payButton.click();
	await expect(page.getByText('Cobrado').first()).toBeVisible({ timeout: 25_000 });
	await expect(page.getByRole('button', { name: 'Marcar cobrado' })).toHaveCount(0);

	// --- Mark as unpaid (revoke the collection) ----------------------------
	await page.getByRole('button', { name: 'Marcar no cobrado' }).click();
	const unpaidDialog = page.getByRole('alertdialog');
	await expect(unpaidDialog).toBeVisible();
	await unpaidDialog.getByRole('button', { name: 'Sí, anular cobros' }).click();
	await expect(page.getByText('No cobrado').first()).toBeVisible({ timeout: 25_000 });
	await expect(page.getByRole('button', { name: 'Marcar cobrado' })).toBeVisible({
		timeout: 25_000
	});

	// Typing a product on an order must not add it to the catalog.
	await page.goto('/orders/new');
	await expect(page.getByLabel('Producto')).toBeVisible();
	await expect(page.locator(`#product-options option[value="${productName}"]`)).toHaveCount(0);
	await page.goto(`/orders/${orderId}`);

	// --- Edit --------------------------------------------------------------
	await page.getByRole('link', { name: 'Editar' }).click();
	await expect(page).toHaveURL(new RegExp(`/orders/${orderId}/edit$`));
	await expect(page.getByLabel('Cantidad')).toHaveValue('2');

	await page.getByLabel('Cantidad').fill('3');
	await page.getByRole('button', { name: 'Guardar cambios' }).click();

	await expect(page).toHaveURL(new RegExp(`/orders/${orderId}\\?updated=1`), { timeout: 25_000 });
	await expect(page.getByText('30,00 €').first()).toBeVisible({ timeout: 25_000 });
	await expect(page.getByText('3 × 10,00 €')).toBeVisible();

	// --- Delete customer (while the order still exists) --------------------
	// Customers live inside "Nuevo": the section is collapsed by default.
	await page.goto('/orders/new');
	await page.locator('details#clientes summary').click();

	const customerRow = page.locator('li').filter({ hasText: customerName }).first();
	await expect(customerRow).toBeVisible({ timeout: 25_000 });
	await expect(customerRow).toContainText('1 pedido');
	await customerRow.getByRole('button', { name: 'Eliminar' }).click();

	const deleteCustomerDialog = page.getByRole('alertdialog');
	await expect(deleteCustomerDialog).toBeVisible();
	await expect(deleteCustomerDialog).toContainText(customerName);
	await expect(deleteCustomerDialog).toContainText('1 pedido');
	await deleteCustomerDialog.getByRole('button', { name: 'Sí, eliminar' }).click();

	// Deletion happens in place: no navigation, so an order draft would survive.
	await expect(page).toHaveURL(/\/orders\/new/, { timeout: 25_000 });
	await expect(page.getByText(`${customerName} eliminado.`)).toBeVisible({ timeout: 25_000 });
	await expect(page.locator('li').filter({ hasText: customerName })).toHaveCount(0, {
		timeout: 25_000
	});

	// The historical order keeps the name and can still be edited.
	await page.goto(`/orders/${orderId}`);
	await expect(page.getByText(customerName)).toBeVisible({ timeout: 25_000 });
	await page.getByRole('link', { name: 'Editar' }).click();
	await expect(page.getByLabel('Cliente').locator('option:checked')).toHaveText(customerName);
	await page.getByLabel('Cantidad').fill('4');
	await page.getByRole('button', { name: 'Guardar cambios' }).click();
	await expect(page).toHaveURL(new RegExp(`/orders/${orderId}\\?updated=1`), { timeout: 25_000 });
	await expect(page.getByText('40,00 €').first()).toBeVisible({ timeout: 25_000 });

	// --- Delete order ------------------------------------------------------
	await page.getByRole('button', { name: 'Eliminar pedido' }).click();
	const deleteOrderDialog = page.getByRole('alertdialog');
	await expect(deleteOrderDialog).toBeVisible();
	await deleteOrderDialog.getByRole('button', { name: 'Sí, eliminar' }).click();

	await expect(page).toHaveURL(new RegExp(`/orders\\?deleted=${code}`), { timeout: 25_000 });
	await expect(page.getByText(`Pedido ${code} eliminado.`)).toBeVisible({ timeout: 25_000 });

	// The deleted order is gone from the list (the confirmation banner is not a link).
	await expect(page.locator('a[href^="/orders/"]').filter({ hasText: code })).toHaveCount(0, {
		timeout: 25_000
	});

	// And the detail page says it was deleted, not that it never arrived.
	await page.goto(`/orders/${orderId}`);
	await expect(page.getByText('Este pedido está eliminado.')).toBeVisible({ timeout: 25_000 });

	expect(browserDialogs).toBe(0);
});
