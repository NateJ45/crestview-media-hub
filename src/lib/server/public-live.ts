// The live values a public page's blocks need, loaded only for the blocks it has: open roles
// and bench depth for `openRoles`, `bench` and `controlRoom`, the next Sundays for `shadowSundays` and `firstSunday`, Subsplash's
// latest sermons for `sermons` (only with `subsplash`, the Worker env, and the feed on). Counts,
// dates and public titles only, never a name. Every loader here never throws (an empty list
// draws a calm fallback) and only reads: a public request never writes to D1.
import type { Block, FirstSundayBlock, LiveData, ShadowSundaysBlock } from '#lib/blocks/types.js';
import type { SubsplashEnv } from '#lib/subsplash.js';
import { figuresFrom } from '#lib/blocks/figures.js';
import { jobInUse } from '#lib/catalog.js';
import { loadBench, loadOpenRoles, loadShadowSundays } from './public-sunday';
import { loadSubsplash } from './subsplash';

export async function loadPublicLive(
	db: D1Database,
	blocks: Block[],
	today: string,
	opts: { subsplash?: SubsplashEnv; now?: Date } = {}
): Promise<Pick<LiveData, 'roles' | 'bench' | 'figures' | 'sundays' | 'subsplash'>> {
	const shown = blocks.filter((b) => !b.hidden);
	const has = (t: Block['type']) => shown.some((b) => b.type === t);
	const wantRoles = has('openRoles');
	// The figures band reads the same bench rows (totals only), and only when a live row is asked for.
	const wantFigures = shown.some(
		(b) =>
			b.type === 'figures' && b.items.some((i) => i.figure === 'trained' || i.figure === 'learning')
	);
	const wantBench = wantRoles || has('bench') || has('controlRoom') || wantFigures;
	const shadow = shown.find(
		(b): b is ShadowSundaysBlock | FirstSundayBlock =>
			b.type === 'shadowSundays' || b.type === 'firstSunday'
	);
	// The sermons block and the live stage (whose selector lists the recent services) both want it.
	const sermons = shown.find((b) => b.type === 'sermons' || b.type === 'liveStage');
	const [allRoles, allBench, sundays, subsplash] = await Promise.all([
		wantRoles ? loadOpenRoles(db, today) : Promise.resolve(undefined),
		wantBench ? loadBench(db, today) : Promise.resolve(undefined),
		shadow ? loadShadowSundays(db, today, shadow.count ?? 4) : Promise.resolve(undefined),
		sermons && opts.subsplash
			? loadSubsplash(db, opts.subsplash, opts.now ?? new Date())
			: Promise.resolve(undefined)
	]);
	// A job a team has stopped using is never offered or counted on a public page.
	const roles = allRoles?.filter((r) => jobInUse(r.key));
	const bench = allBench?.filter((r) => jobInUse(r.key));
	return {
		...(roles ? { roles } : {}),
		...(bench ? { bench } : {}),
		...(wantFigures && bench?.length ? { figures: figuresFrom(bench) } : {}),
		...(sundays ? { sundays } : {}),
		...(subsplash ? { subsplash } : {})
	};
}
