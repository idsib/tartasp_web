import { defineParams } from '@sveltejs/kit/params';

/**
 * Param matchers for SvelteKit 3.
 *
 * In Kit 3 matchers are no longer individual files in `src/params/`; they are
 * declared here and referenced by name in route segments, e.g. `[id=uuid]`.
 */
export const params = defineParams({
	/** UUID v4-ish identifier used as primary key for every domain entity. */
	uuid: (param) => {
		return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(param)
			? param
			: undefined;
	},

	/** ISO date (yyyy-mm-dd), used by delivery dates and production schedules. */
	isodate: (param) => {
		if (!/^\d{4}-\d{2}-\d{2}$/.test(param)) return undefined;
		const date = new Date(`${param}T00:00:00Z`);
		return Number.isNaN(date.getTime()) ? undefined : param;
	},

	/** Slug for catalog routes (categories, products). */
	slug: (param) => (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(param) ? param : undefined)
});
