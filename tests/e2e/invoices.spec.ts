import { expect, test, type Page } from '@playwright/test';

const EMAIL = process.env.E2E_EMAIL ?? 'test@tartaspaola.com';
const PASSWORD = process.env.E2E_PASSWORD ?? 'TartasPaola!2026';

// Opt-in: signs in against a real Supabase project and writes real rows.
const AUTHENTICATED = process.env.E2E_AUTH === '1';
test.skip(!AUTHENTICATED, 'Needs a real Supabase project: run with E2E_AUTH=1');

/** Wait until the outbox has no pending/failed entries. */
async function waitForOutbox(page: Page): Promise<void> {
	await expect
		.poll(
			async () =>
				page.evaluate(async () => {
					const database = await new Promise<IDBDatabase>((resolve, reject) => {
						const request = indexedDB.open('tartaspaola');
						request.onsuccess = () => resolve(request.result);
						request.onerror = () => reject(request.error);
					});

					try {
						if (!database.objectStoreNames.contains('sync_queue')) return 0;

						const rows = await new Promise<{ status: string }[]>((resolve, reject) => {
							const transaction = database.transaction('sync_queue', 'readonly');
							const request = transaction.objectStore('sync_queue').getAll();
							request.onsuccess = () => resolve(request.result as { status: string }[]);
							request.onerror = () => reject(request.error);
						});

						return rows.filter((row) => row.status !== 'done').length;
					} finally {
						database.close();
					}
				}),
			{ timeout: 25_000 }
		)
		.toBe(0);
}

test('creates, previews, issues and reopens a company invoice', async ({ page }) => {
	const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
	const customerName = `Empresa Factura ${suffix}`;
	const description = `Tarta de empresa ${suffix}`;

	await page.goto('/login');
	await page.getByLabel('Email').fill(EMAIL);
	await page.getByLabel('Contraseña').fill(PASSWORD);
	await page.getByRole('button', { name: 'Iniciar sesión' }).click();
	await expect(page).toHaveURL(/\/dashboard/, { timeout: 25_000 });

	// Facturas lives inside Pedidos.
	await page.goto('/orders');
	await page.getByRole('link', { name: 'Facturas' }).click();
	await expect(page).toHaveURL(/\/invoices$/, { timeout: 25_000 });
	await page.getByRole('link', { name: 'Nueva factura' }).click();
	await expect(page).toHaveURL(/\/invoices\/new$/, { timeout: 25_000 });

	await page.locator('input[name="customerName"]').fill(customerName);
	await page.getByLabel('CIF/NIF del cliente').fill('B12345678');
	await page.getByLabel('Dirección', { exact: true }).fill('Calle Mayor 1, Madrid');
	await page.getByLabel('% IVA').selectOption('10');
	await page.getByLabel(/^Descripción/).fill(description);
	await page.getByLabel('Cantidad', { exact: true }).fill('2');
	await page.getByLabel('Precio unidad', { exact: true }).fill('28');

	// Live preview, no update button: typing already shows the money.
	const preview = page.locator('.invoice-pages').first();
	await expect(preview).toContainText(description);
	await expect(preview).toContainText('56,00');
	await expect(preview).toContainText('61,60');

	await page.getByRole('button', { name: 'GUARDAR BORRADOR' }).click();
	await expect(page.getByText('Borrador guardado.')).toBeVisible({ timeout: 15_000 });
	await waitForOutbox(page);

	// The draft is saved under its own URL, so a reload reopens it.
	await page.reload();
	await expect(page.locator('input[name="customerName"]')).toHaveValue(customerName, {
		timeout: 15_000
	});
	await expect(page.locator('.invoice-pages').first()).toContainText(description);

	const downloadPromise = page.waitForEvent('download', { timeout: 30_000 });
	await page.getByRole('button', { name: 'GENERAR PDF' }).click();
	const download = await downloadPromise;
	expect(download.suggestedFilename()).toMatch(
		/^Factura-F-\d{4}-\d{3}-Empresa-Factura-[a-z0-9]+\.pdf$/
	);
	await expect(page.getByText(/Factura F-\d{4}\/\d{3} emitida/)).toBeVisible({
		timeout: 15_000
	});
	await expect(page.getByRole('button', { name: 'DESCARGAR FACTURA' })).toBeVisible();
	await waitForOutbox(page);

	// An issued invoice reopens read-only but remains downloadable.
	await page.reload();
	await expect(page.getByText(/Factura emitida\. Es un documento definitivo/)).toBeVisible({
		timeout: 15_000
	});
	await expect(page.locator('input[name="customerName"]')).toBeDisabled();
	await expect(page.getByRole('button', { name: 'DESCARGAR FACTURA' })).toBeVisible();

	// It is listed as issued, with the total derived from its lines and VAT.
	await page.getByRole('link', { name: 'VOLVER A PEDIDOS' }).click();
	await expect(page).toHaveURL(/\/orders$/, { timeout: 25_000 });
	await page.getByRole('link', { name: 'Facturas' }).click();
	await expect(page).toHaveURL(/\/invoices$/, { timeout: 25_000 });
	const row = page.getByRole('link').filter({ hasText: customerName });
	await expect(row).toContainText('Emitida');
	await expect(row).toContainText('61,60');
});
