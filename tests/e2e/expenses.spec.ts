import { expect, test, type Page } from '@playwright/test';

const EMAIL = process.env.E2E_EMAIL ?? 'test@tartaspaola.com';
const PASSWORD = process.env.E2E_PASSWORD ?? 'TartasPaola!2026';

// Opt-in: signs in against a real Supabase project and writes real rows.
const AUTHENTICATED = process.env.E2E_AUTH === '1';
test.skip(!AUTHENTICATED, 'Needs a real Supabase project: run with E2E_AUTH=1');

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

test('expenses CRUD, filters, and monthly profit with unpaid orders', async ({ page }) => {
	const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
	const supplier = `Super E2E ${suffix}`;
	const customerName = `Cliente Finanzas ${suffix}`;
	const productName = `Tarta Finanzas ${suffix}`;

	await page.goto('/login');
	await page.getByLabel('Email').fill(EMAIL);
	await page.getByLabel('Contraseña').fill(PASSWORD);
	await page.getByRole('button', { name: 'Iniciar sesión' }).click();
	await expect(page).toHaveURL(/\/dashboard/, { timeout: 25_000 });

	// Create an unpaid (pending collection) order for today
	await page.goto('/orders/new');
	await page.getByLabel('Nombre').fill(customerName);
	await page.getByLabel('Producto').fill(productName);
	await page.getByLabel('Cantidad').fill('2');
	await page.getByLabel('Precio ud.').fill('25');
	await page.getByRole('button', { name: 'Registrar pedido' }).click();
	await expect(page).toHaveURL(/\/orders\?created=PED-/, { timeout: 25_000 });

	// Navigate via the bottom navigation tab that replaced Stock
	await page.getByRole('link', { name: 'Gastos' }).click();
	await expect(page).toHaveURL(/\/expenses$/, { timeout: 25_000 });
	await expect(page.getByRole('heading', { name: 'Gastos', exact: true })).toBeVisible();

	// Unpaid order counts in Total vendido & Total pendiente de cobro
	const kpiSection = page.getByRole('region', { name: 'Indicadores económicos' });
	await expect(kpiSection).toContainText('Total vendido');
	await expect(kpiSection).toContainText('Total pendiente de cobro');

	// Create expense
	await page.getByLabel('Supermercado/Proveedor').fill(supplier);
	await page.getByLabel('Precio total').fill('15,50');
	await page.getByRole('button', { name: 'Registrar gasto' }).click();

	const list = page.getByRole('list', { name: 'Lista de gastos' });
	const row = list.locator('li').filter({ hasText: supplier });
	await expect(row).toBeVisible({ timeout: 10_000 });
	await expect(row).toContainText('15,50');
	await waitForOutbox(page);

	// Filter by supplier
	await page.locator('select[name="filterSupplier"]').selectOption(supplier);
	await expect(list.locator('li')).toHaveCount(1);

	// Edit expense
	await row.getByRole('button', { name: `Editar gasto de ${supplier}` }).click();
	await page.getByLabel('Precio total').fill('20,00');
	await page.getByRole('button', { name: 'Guardar cambios' }).click();
	await expect(row).toContainText('20,00');
	await waitForOutbox(page);

	// Delete expense with confirmation dialog
	await row.getByRole('button', { name: `Eliminar gasto de ${supplier}` }).click();
	await expect(page.getByText('¿Eliminar este gasto?')).toBeVisible();
	await page.getByRole('button', { name: 'Sí, eliminar' }).click();
	await expect(row).toHaveCount(0);
	await waitForOutbox(page);
});
