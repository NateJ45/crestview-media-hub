// Needs you's one set of actions (/admin). A row is settled by the desk its job, swap or sign-up
// belongs to, read from the record and never from the form, and each desk's own action then checks
// the person (needs-av-actions.ts, needs-creative.ts). So one page decides no more than the two did.
import type { RequestEvent } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { slotTeam } from '#lib/rota-teams.js';
import { slotOf } from './gap-actions.js';
import { learnTeam } from './learn-requests.js';
import { avNeedsActions } from './needs-av-actions.js';
import { creativeNeedsActions } from './needs-creative.js';
import { swapTeamOf } from './swaps.js';

type Run = (event: RequestEvent) => unknown;
type Both = keyof typeof avNeedsActions & keyof typeof creativeNeedsActions;

/** Which half answers: Creative only when the record says so. */
const desk: Partial<Record<Both, (f: FormData, event: RequestEvent) => Promise<boolean>>> = {
	ask: async (f) => slotTeam(String(f.get('slot') ?? '')) === 'creative',
	askInTurn: async (f) => slotTeam(String(f.get('slot') ?? '')) === 'creative',
	fillNow: async (f) => slotTeam(String(f.get('slot') ?? '')) === 'creative',
	stopInTurn: async (f) => creativeSlot(await slotOf('cover_cascades', String(f.get('cascade')))),
	withdraw: async (f) => creativeSlot(await slotOf('slot_requests', String(f.get('request')))),
	approveLearn: async (f) => (await learnTeam(env.DB, String(f.get('learn') ?? ''))) === 'creative',
	declineLearn: async (f) => (await learnTeam(env.DB, String(f.get('learn') ?? ''))) === 'creative',
	approveSwap: async (f) => (await swapTeamOf(env.DB, String(f.get('swap') ?? ''))) === 'creative',
	refuseSwap: async (f) => (await swapTeamOf(env.DB, String(f.get('swap') ?? ''))) === 'creative',
	reopenSwap: async (f) => (await swapTeamOf(env.DB, String(f.get('swap') ?? ''))) === 'creative',
	// The AV half answers any sign-up, the Creative half its own: whichever the person has.
	enquiryDone: async (_f, e) => !can(e.locals.roles, 'enquiries.read'),
	enquiryBack: async (_f, e) => !can(e.locals.roles, 'enquiries.read')
};
const creativeSlot = (slot: string | null) => !!slot && slotTeam(slot) === 'creative';

function pick(name: Both): Run {
	const isCreative = desk[name];
	const av = avNeedsActions[name] as unknown as Run;
	if (!isCreative) return av;
	const creative = creativeNeedsActions[name] as unknown as Run;
	return async (event) => {
		const form = await event.request.clone().formData();
		return (await isCreative(form, event)) ? creative(event) : av(event);
	};
}

export const needsActions = {
	...avNeedsActions,
	...(Object.fromEntries(
		(Object.keys(desk) as Both[]).map((k) => [k, pick(k)])
	) as unknown as Partial<typeof avNeedsActions>)
} as typeof avNeedsActions;
