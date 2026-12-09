// Tests only: puts a rota in the hub the way a live database holds it. The Sheet is retired, so a
// spec no longer feeds the pull a fake Sheet: it seeds the hub's own tables (`av_*`, `av_leaders`,
// `av_draft`, `creative_*`) from a placeholder snapshot, writes that snapshot as the mirror, then
// runs the pull once so the tables are laid over it exactly as live.
import type { Snapshot } from '#lib/rota-types.js';
import { seedLeaders } from './av-access';
import { seedAv, seedAvDraft } from './av-rota';
import { seedCreative } from './creative-rota';
import { upsertSnapshot } from './db';
import { fixtureSnapshot } from './sheet';
import { refreshMirror, type SyncResult } from './sync';

export async function seedRota(
	db: D1Database,
	snap: Snapshot = fixtureSnapshot(),
	now = new Date('2026-11-01T12:00:00Z')
): Promise<SyncResult> {
	const copy = structuredClone(snap);
	await seedAv(db, copy, now);
	await seedLeaders(db, copy.setup.coordinators, now);
	await seedAvDraft(db, copy, now);
	await seedCreative(db, copy, now);
	await upsertSnapshot(db, copy, '');
	return refreshMirror({ DB: db }, { force: true, who: 'test' });
}
