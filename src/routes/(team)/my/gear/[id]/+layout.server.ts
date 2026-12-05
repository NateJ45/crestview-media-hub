// The list pane beside one gear item (ui/ListPane): the rest of the equipment, so someone
// working down the list hops to the next item without going back. A Creative-only reader gets
// the photo and video kit only, as on the list. Never reads params, so moving between items
// does not run it again. Layout guards do not cover loads: this checks the capability itself.
import { env } from 'cloudflare:workers';
import { GEAR_STATE_WORDS, gearHref, jobWords } from '#lib/gear.js';
import { isKitJob } from '#lib/kit.js';
import { openFaultCounts } from '#lib/server/faults.js';
import { listGear } from '#lib/server/gear.js';
import { requireCan } from '#lib/server/guards.js';
import { onlyKit } from '#lib/server/kit-access.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, url }) => {
	const kitOnly = onlyKit(locals.roles);
	requireCan(locals, kitOnly ? 'shoots.read' : 'gear.read', url);
	const [all, faults] = await Promise.all([listGear(env.DB), openFaultCounts(env.DB)]);
	const items = kitOnly ? all.filter((i) => isKitJob(i.job)) : all;
	return {
		pane: items.map((i) => {
			const wrong = i.state !== 'working' || !!faults[i.id];
			return {
				key: i.id,
				href: gearHref(i.id),
				title: i.name,
				meta: [i.room, jobWords(i.job)].filter(Boolean).join(' · '),
				job: i.job || undefined,
				tags: wrong ? ['attention'] : [],
				// Amber at most, always in words (the Gear rule: never red or green).
				badge:
					i.state !== 'working'
						? ({ label: GEAR_STATE_WORDS[i.state], tone: 'warn' } as const)
						: faults[i.id]
							? ({
									label: `${faults[i.id]} open ${faults[i.id] === 1 ? 'fault' : 'faults'}`,
									tone: 'warn'
								} as const)
							: undefined
			};
		})
	};
};
