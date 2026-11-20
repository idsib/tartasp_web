import type { RequestHandler } from './$types';

/** Health probe for uptime checks and the CI smoke test. */
export const GET: RequestHandler = async () => {
	return Response.json({
		ok: true,
		app: 'tartas-paola',
		time: new Date().toISOString()
	});
};
