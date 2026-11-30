// The First Sunday pack: one `documents` row per team (kind 'first-sunday', slug = team),
// structured parts in meta.parts and an optional "More to know" body in the shared editor.
// Readers get the published copy, or the starting wording until one is published, so the page
// is never blank. Routes check the capability; these helpers do not.
import { DEFAULT_PACKS, partsOf, type PackParts, type PackTeam } from '#lib/first-sunday.js';
import { createDocument, getBySlug, getPublished, type Doc } from './documents.js';

export const PACK_KIND = 'first-sunday';

export interface Pack {
	team: PackTeam;
	title: string;
	body: string;
	parts: PackParts;
	/** False while the starting wording shows. */
	published: boolean;
}

export async function livePack(db: D1Database, team: PackTeam): Promise<Pack> {
	const p = await getPublished(db, PACK_KIND, team);
	if (p)
		return { team, title: p.title, body: p.body, parts: partsOf(p.meta, team), published: true };
	const d = DEFAULT_PACKS[team];
	return { team, title: d.title, body: '', parts: d.parts, published: false };
}

/** The editor's working copy, made from the starting wording the first time it is opened. */
export async function packDoc(db: D1Database, team: PackTeam, by: string): Promise<Doc> {
	const have = await getBySlug(db, PACK_KIND, team);
	if (have) return have;
	const d = DEFAULT_PACKS[team];
	const r = await createDocument(
		db,
		{ kind: PACK_KIND, slug: team, title: d.title, body: '', meta: { parts: d.parts } },
		by
	);
	if (r.ok) return r.doc;
	// Two editors opened it at once: the other one's create won.
	const again = await getBySlug(db, PACK_KIND, team);
	if (!again) throw new Error(`Could not create the ${team} pack`);
	return again;
}
