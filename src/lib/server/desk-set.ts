// The sound desk trainer's pictures and control map (DESIGN.md "Sound desk trainer"). They live
// in R2 `MEDIA` under desk/, never in the repo: `scripts/desk-import.mjs` puts a folder of
// renders in as one versioned set (desk/<version>/set.json, controls.json and <view>.webp) and
// points desk/current.json at it, so better renders swap in by importing a new folder.
// Anything missing or malformed gives null: the page then shows the flat drawing instead.
import {
	DESK_PREFIX,
	VERSION_RE,
	VIEW_RE,
	deskKey,
	parseControlMap,
	type DeskSet
} from '#lib/desk.js';

async function json(bucket: R2Bucket, key: string): Promise<unknown> {
	const obj = await bucket.get(key);
	return obj ? await obj.json() : null;
}

/**
 * The set in use, with its control map cut down to the ids in `keep` (the trainer's words).
 * `known` lists the view ids the trainer has words for; any other picture is ignored.
 */
export async function loadDeskSet(
	bucket: R2Bucket | undefined,
	keep: ReadonlySet<string>,
	known: readonly string[]
): Promise<DeskSet | null> {
	if (!bucket) return null;
	try {
		const current = (await json(bucket, `${DESK_PREFIX}current.json`)) as {
			version?: unknown;
		} | null;
		const version = current?.version;
		if (typeof version !== 'string' || !VERSION_RE.test(version)) return null;
		const set = (await json(bucket, deskKey(version, 'set.json'))) as {
			views?: unknown;
			variants?: { light?: unknown; booth?: unknown };
		} | null;
		if (!Array.isArray(set?.views)) return null;
		const views = set.views.filter(
			(v): v is string => typeof v === 'string' && VIEW_RE.test(v) && known.includes(v)
		);
		if (!views.length) return null;
		const boxes = parseControlMap(await json(bucket, deskKey(version, 'controls.json')), keep);
		if (!boxes) return null;
		// Keep the trainer's order of views, not the import's. A twin needs its base picture.
		const order = known.filter((v) => views.includes(v));
		const twins = (list: unknown) =>
			Array.isArray(list) ? order.filter((v) => list.includes(v)) : [];
		return {
			version,
			views: order,
			light: twins(set.variants?.light),
			booth: twins(set.variants?.booth),
			boxes
		};
	} catch {
		return null;
	}
}

/** The R2 key for one picture of a set, or null for anything that is not one. */
export function deskImageKey(version: string, file: string): string | null {
	const view = /^([a-z0-9-]{1,60})\.webp$/.exec(file)?.[1];
	if (!VERSION_RE.test(version) || !view) return null;
	return deskKey(version, `${view}.webp`);
}
