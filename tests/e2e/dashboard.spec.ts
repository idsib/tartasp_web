import { expect, test, type Page } from '@playwright/test';

const EMAIL = process.env.E2E_EMAIL ?? 'test@tartaspaola.com';
const PASSWORD = process.env.E2E_PASSWORD ?? 'TartasPaola!2026';

// Opt-in: this test signs in against the real project and writes data, so the
// default suite (which runs with placeholder credentials) skips it.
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

test("the dashboard summarizes today's deliveries and low stock", async ({ page }) => {
	// Unique per run and per project: desktop and mobile run in parallel
	// against the same database.
	const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
	const customerName = `Cliente E2E ${suffix}`;
	const productName = `Tarta E2E ${suffix}`;
	const ingredientName = `Ingrediente E2E ${suffix}`;

	await page.goto('/login');
	await page.getByLabel('Email').fill(EMAIL);
	await page.getByLabel('Contraseña').fill(PASSWORD);
	await page.getByRole('button', { name: 'Iniciar sesión' }).click();
	await expect(page).toHaveURL(/\/dashboard/, { timeout: 25_000 });

	await expect(page.getByRole('heading', { name: /^Hola, / })).toBeVisible({ timeout: 25_000 });
	await expect(page.getByText('Pendiente de cobro')).toBeVisible();

	// --- An order due today shows up in "Hoy" ------------------------------
	// The delivery date defaults to today, which is exactly what the home
	// screen is supposed to surface.
	await page.goto('/orders/new');
	await page.getByLabel('Nombre').fill(customerName);
	await page.getByLabel('Producto').fill(productName);
	await page.getByLabel('Cantidad').fill('2');
	await page.getByLabel('Precio ud.').fill('10');
	await page.getByRole('button', { name: 'Registrar pedido' }).click();
	await expect(page).toHaveURL(/\/orders\?created=PED-/, { timeout: 25_000 });

	await page.goto('/dashboard');
	const todaySection = page.getByRole('region', { name: 'Entregas de hoy' });
	const orderRow = todaySection.locator('a[href^="/orders/"]').filter({ hasText: customerName });
	await expect(orderRow).toBeVisible({ timeout: 25_000 });
	await expect(orderRow).toContainText('20,00 €');
	await expect(orderRow).toContainText('Falta 20,00 €');

	// --- An ingredient with no stock and a minimum is flagged --------------
	await page.goto('/inventory/new');
	await page.getByLabel('Nombre').fill(ingredientName);
	await page.getByLabel('Stock mínimo').fill('5');
	await page.getByLabel('Coste por unidad').fill('2,50');
	await page.getByRole('button', { name: 'Crear ingrediente' }).click();
	await expect(page).toHaveURL(/\/inventory\?created=/, { timeout: 25_000 });

	await page.goto('/dashboard');
	const stockSection = page.getByRole('region', { name: 'Stock' });
	const alertRow = stockSection
		.locator('a[href^="/inventory/"]')
		.filter({ hasText: ingredientName });
	await expect(alertRow).toBeVisible({ timeout: 25_000 });
	await expect(alertRow).toContainText('Mínimo 5 kg');
	await expect(alertRow).toContainText('en stock');

	// The card links straight to the ingredient so it can be topped up.
	await alertRow.click();
	await expect(page).toHaveURL(/\/inventory\/[0-9a-f-]{36}$/, { timeout: 25_000 });
	await expect(page.getByRole('heading', { name: ingredientName, level: 2 })).toBeVisible();

	// --- Undo a manual movement from the home screen -----------------------
	await page.getByLabel('Cantidad que entra').fill('3');
	await page.getByRole('button', { name: 'Registrar movimiento' }).click();
	await expect(page.getByText(/Quedan 3 kg/)).toBeVisible();
	await waitForOutbox(page);

	await page.goto('/dashboard');
	const movementRow = stockSection
		.locator('li')
		.filter({ hasText: ingredientName })
		.filter({ hasText: '+3 kg' });
	await expect(movementRow).toHaveCount(1, { timeout: 25_000 });

	await movementRow.getByRole('button', { name: `Borrar movimiento de ${ingredientName}` }).click();
	await expect(page.getByText('¿Borrar este movimiento?')).toBeVisible();
	await page.getByRole('button', { name: 'Sí, borrar' }).click();

	await expect(movementRow).toHaveCount(0);
	await waitForOutbox(page);
});
