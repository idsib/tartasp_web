import { expect, test, type Page } from '@playwright/test';

const EMAIL = process.env.E2E_EMAIL ?? 'test@tartaspaola.com';
const PASSWORD = process.env.E2E_PASSWORD ?? 'TartasPaola!2026';

// Opt-in: this test signs in against the real project and writes data, so the
// default suite (which runs with placeholder credentials) skips it.
const AUTHENTICATED = process.env.E2E_AUTH === '1';
test.skip(!AUTHENTICATED, 'Needs a real Supabase project: run with E2E_AUTH=1');

/**
 * Wait until the outbox has no pending/failed entries.
 *
 * The optimistic balance is written locally, so only the queue tells us
 * whether Supabase actually accepted the movement (RLS, triggers, FK...).
 */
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

test('an ingredient can be created, moved and edited', async ({ page }) => {
	// Unique per run and per project: desktop and mobile run in parallel
	// against the same database.
	const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
	const name = `Ingrediente E2E ${suffix}`;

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
	await page.goto('/inventory');
	await page.getByRole('link', { name: '+ Ingrediente' }).click();
	await expect(page).toHaveURL(/\/inventory\/new$/, { timeout: 25_000 });

	await page.getByLabel('Nombre').fill(name);
	await page.getByLabel('Stock mínimo').fill('5');
	await page.getByLabel('Coste por unidad').fill('2,50');
	await page.getByRole('button', { name: 'Crear ingrediente' }).click();

	await expect(page).toHaveURL(/\/inventory\?created=/, { timeout: 25_000 });
	await expect(page.getByText(`${name} creado.`)).toBeVisible();

	const row = page.locator('a[href^="/inventory/"]').filter({ hasText: name }).first();
	await expect(row).toBeVisible({ timeout: 25_000 });
	await row.click();

	await expect(page).toHaveURL(/\/inventory\/[0-9a-f-]{36}$/, { timeout: 25_000 });
	const ingredientId = new URL(page.url()).pathname.split('/').pop() ?? '';
	await expect(page.getByRole('heading', { name, level: 2 })).toBeVisible({ timeout: 25_000 });
	await expect(page.getByText('Sin reservas')).toBeVisible();

	// --- Entry -------------------------------------------------------------
	await page.getByLabel('Cantidad que entra').fill('10');
	await page.getByRole('button', { name: 'Registrar movimiento' }).click();
	await expect(page.getByText(/Quedan 10 kg/)).toBeVisible();
	await waitForOutbox(page);

	// --- Exit --------------------------------------------------------------
	await page.getByRole('button', { name: 'Salida', exact: true }).click();
	await page.getByLabel('Cantidad que sale').fill('1,5');
	await page.getByRole('button', { name: 'Registrar movimiento' }).click();
	await expect(page.getByText(/Quedan 8,5 kg/)).toBeVisible();
	await waitForOutbox(page);

	// --- Count -------------------------------------------------------------
	await page.getByRole('button', { name: 'Recuento', exact: true }).click();
	await page.getByLabel('Cantidad contada').fill('8');
	await page.getByRole('button', { name: 'Registrar movimiento' }).click();
	await expect(page.getByText(/Recuento guardado\. Quedan 8 kg/)).toBeVisible();
	await waitForOutbox(page);

	// Drop the local cache and reload: what is shown now comes from Supabase,
	// so the ledger and its balance really round-tripped through the triggers.
	await page.goto('/api/health');
	await page.evaluate(
		() =>
			new Promise<void>((resolve, reject) => {
				const request = indexedDB.deleteDatabase('tartaspaola');
				request.onsuccess = () => resolve();
				request.onerror = () => reject(request.error);
				request.onblocked = () => resolve();
			})
	);
	await page.goto(`/inventory/${ingredientId}`);

	await expect(page.getByRole('heading', { name, level: 2 })).toBeVisible({ timeout: 25_000 });
	await expect(page.getByText('8 kg').first()).toBeVisible({ timeout: 25_000 });

	const history = page.getByRole('list', { name: 'Movimientos de stock' });
	await expect(history.getByText('Entrada', { exact: true })).toBeVisible();
	await expect(history.getByText('Salida', { exact: true }).first()).toBeVisible();
	await expect(history.getByText('Recuento', { exact: true })).toBeVisible();

	// --- Edit: raise the minimum so the badge appears ----------------------
	await page.getByRole('link', { name: 'Editar' }).click();
	await expect(page).toHaveURL(new RegExp(`/inventory/${ingredientId}/edit$`), { timeout: 25_000 });
	await page.getByLabel('Stock mínimo').fill('10');
	await page.getByRole('button', { name: 'Guardar cambios' }).click();

	await expect(page).toHaveURL(new RegExp(`/inventory/${ingredientId}\\?updated=1`), {
		timeout: 25_000
	});
	await expect(page.getByText('Ingrediente actualizado.')).toBeVisible();
	await expect(page.getByText('Bajo mínimo').first()).toBeVisible({ timeout: 25_000 });

	// --- Retire it from the catalog without deleting its history ----------
	await page.getByRole('link', { name: 'Editar' }).click();
	await page.getByLabel('Activo').uncheck();
	await page.getByRole('button', { name: 'Guardar cambios' }).click();
	await expect(page).toHaveURL(new RegExp(`/inventory/${ingredientId}\\?updated=1`), {
		timeout: 25_000
	});
	await expect(page.getByText('Inactivo').first()).toBeVisible({ timeout: 25_000 });

	// --- Delete it: hidden from the app, history kept ----------------------
	await page.getByRole('button', { name: 'Eliminar', exact: true }).click();
	await expect(page.getByText(`¿Eliminar ${name}?`)).toBeVisible();
	await page.getByRole('button', { name: 'Sí, eliminar' }).click();

	await expect(page).toHaveURL(/\/inventory\?deleted=/, { timeout: 25_000 });
	await expect(page.getByText(`${name} eliminado.`)).toBeVisible();
	await expect(page.locator('a[href^="/inventory/"]').filter({ hasText: name })).toHaveCount(0);

	expect(browserDialogs).toBe(0);
});
