// The small picture for the "Sound desk" card (DESIGN.md "Ways into the sound desk"). Reads only
// desk/current.json and that version's set.json from R2 `MEDIA` (never the control map), so the
// Academy home pays two small reads. Missing or malformed gives null: the card shows the
// drawing. Never throws.
import { DESK_PREFIX, VERSION_RE, VIEW_RE, deskKey } from '#lib/desk.js';
import { deskPicture, type DeskPicture } from '#lib/desk-entry.js';

async function json(bucket: R2Bucket, key: string): Promise<unknown> {
	const obj = await bucket.get(key);
	return obj ? await obj.json() : null;
}

export async function loadDeskPicture(bucket: R2Bucket | undefined): Promise<DeskPicture | null> {
	if (!bucket) return null;
	try {
		const current = (await json(bucket, `${DESK_PREFIX}current.json`)) as {
			version?: unknown;
		} | null;
		const version = current?.version;
		if (typeof version !== 'string' || !VERSION_RE.test(version)) return null;
		const set = (await json(bucket, deskKey(version, 'set.json'))) as {
			views?: unknown;
			variants?: { light?: unknown };
		} | null;
		const list = (v: unknown) =>
			Array.isArray(v)
				? v.filter((x): x is string => typeof x === 'string' && VIEW_RE.test(x))
				: [];
		return deskPicture({ version, views: list(set?.views), light: list(set?.variants?.light) });
	} catch {
		return null;
	}
}
