// The band learning path (docs/REFERENCE.md "Band learning path and help cards"): a published
// `path` document with the slug `band` if a leader wrote one, else the steps in code. Read only:
// no ticks, no sign-off, nothing that touches the Training tab. A bad document falls back.
import { BAND_PATH_SLUG, BAND_PATH_STEPS, BAND_PATH_TITLE } from '#lib/band-help.js';
import type { PathStep } from '#lib/training-paths.js';
import { getPublished } from './documents.js';
import { cleanSteps, PATH_KIND } from './training-paths.js';

export interface BandPath {
	title: string;
	steps: PathStep[];
}

export async function bandPath(db: D1Database): Promise<BandPath> {
	const fallback = { title: BAND_PATH_TITLE, steps: [...BAND_PATH_STEPS] };
	try {
		const p = await getPublished(db, PATH_KIND, BAND_PATH_SLUG);
		if (!p) return fallback;
		const r = cleanSteps((p.meta as { steps?: unknown } | null)?.steps ?? []);
		return r.ok && r.steps.length
			? { title: p.title || BAND_PATH_TITLE, steps: r.steps }
			: fallback;
	} catch {
		return fallback;
	}
}
