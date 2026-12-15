import { expect, test } from '@playwright/test';

test('a short drag settles; a full swipe opens the adjacent section', async ({ page }, info) => {
	test.skip(info.project.name !== 'mobile' || !process.env.E2E_PASSWORD);
	await page.goto('/login');
	await page.getByLabel('Email').fill(process.env.E2E_EMAIL ?? 'test@tartaspaola.com');
	await page.getByLabel('Contraseña').fill(process.env.E2E_PASSWORD!);
	await page.getByRole('button', { name: 'Iniciar sesión' }).click();
	await expect(page).toHaveURL(/\/dashboard$/);
	const heading = page.getByRole('heading', { name: /^Hola, / });
	const box = await heading.boundingBox();
	if (!box) throw new Error('Falta el saludo de Inicio');
	const touch = await page.context().newCDPSession(page);
	const y = box.y + box.height / 2;
	for (const end of [185, 60]) {
		await touch.send('Input.dispatchTouchEvent', {
			type: 'touchStart',
			touchPoints: [{ x: 220, y }]
		});
		await touch.send('Input.dispatchTouchEvent', {
			type: 'touchMove',
			touchPoints: [{ x: end, y }]
		});
		await expect(page.locator('.section-page')).toHaveClass(/dragging/);
		await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
		await expect(page).toHaveURL(end === 185 ? /\/dashboard$/ : /\/orders$/);
	}
	await expect(
		page
			.getByRole('navigation', { name: 'Navegación principal' })
			.getByRole('link', { name: 'Pedidos' })
	).toHaveAttribute('aria-current', 'page');
});
