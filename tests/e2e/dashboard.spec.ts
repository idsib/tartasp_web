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

test("the dashboard lists today's deliveries and pending money", async ({ page }) => {
	// Unique per run and per project: desktop and mobile run in parallel
	// against the same database.
	const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
	const customerName = `Cliente E2E ${suffix}`;
	const productName = `Tarta E2E ${suffix}`;

	await page.goto('/login');
	await page.getByLabel('Email').fill(EMAIL);
	await page.getByLabel('Contraseña').fill(PASSWORD);
	await page.getByRole('button', { name: 'Iniciar sesión' }).click();
	await expect(page).toHaveURL(/\/dashboard/, { timeout: 25_000 });

	await expect(page.getByRole('heading', { name: /^Hola, / })).toBeVisible({ timeout: 25_000 });
	await expect(page.getByText('Pendiente de cobro')).toBeVisible();

	// --- An order due today counts as pending money and is listed ----------
	// The delivery date defaults to today, so the order appears both in the
	// pending KPI and in the "Pedidos de hoy" list.
	await page.goto('/orders/new');
	await page.getByLabel('Nombre').fill(customerName);
	await page.getByLabel('Producto').fill(productName);
	await page.getByLabel('Cantidad').fill('2');
	await page.getByLabel('Precio ud.').fill('10');
	await page.getByRole('button', { name: 'Registrar pedido' }).click();
	await expect(page).toHaveURL(/\/orders\?created=PED-/, { timeout: 25_000 });
	await waitForOutbox(page);

	await page.goto('/dashboard');
	const pendingCard = page.getByRole('link', { name: /Pendiente de cobro/ });
	await expect(pendingCard).toBeVisible({ timeout: 25_000 });
	await expect(pendingCard).toContainText(/pedidos? por cobrar/);

	const todaySection = page.getByRole('region', { name: 'Pedidos de hoy' });
	const todayRow = todaySection.locator('a[href^="/orders/"]').filter({ hasText: customerName });
	await expect(todayRow).toBeVisible({ timeout: 25_000 });
	await expect(todayRow).toContainText('20,00 €');
	await expect(todayRow).toContainText('No cobrado');

	// It links straight to the order.
	await todayRow.click();
	await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/, { timeout: 25_000 });
	await expect(page.getByText(productName)).toBeVisible();
});
