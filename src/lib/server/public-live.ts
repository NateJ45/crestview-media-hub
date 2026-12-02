// The live values a public page's blocks need, loaded only for the blocks it has: open roles
// and bench depth for `openRoles` and `bench`, the next Sundays for `shadowSundays`. Counts and
// dates only, never a name. Every loader here never throws (an empty list draws a calm fallback).
import type { Block, LiveData } from '#lib/blocks/types.js';
import { loadBench, loadOpenRoles, loadShadowSundays } from './public-sunday';

export async function loadPublicLive(
	db: D1Database,
	blocks: Block[],
	today: string
): Promise<Pick<LiveData, 'roles' | 'bench' | 'sundays'>> {
	const shown = blocks.filter((b) => !b.hidden);
	const has = (t: Block['type']) => shown.some((b) => b.type === t);
	const wantRoles = has('openRoles');
	const wantBench = wantRoles || has('bench');
	const shadow = shown.find((b) => b.type === 'shadowSundays');
	const [roles, bench, sundays] = await Promise.all([
		wantRoles ? loadOpenRoles(db, today) : Promise.resolve(undefined),
		wantBench ? loadBench(db, today) : Promise.resolve(undefined),
		shadow?.type === 'shadowSundays'
			? loadShadowSundays(db, today, shadow.count ?? 4)
			: Promise.resolve(undefined)
	]);
	return {
		...(roles ? { roles } : {}),
		...(bench ? { bench } : {}),
		...(sundays ? { sundays } : {})
	};
}
