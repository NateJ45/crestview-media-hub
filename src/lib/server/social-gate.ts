// Who may open which account of the social desk (docs/REFERENCE.md "Social desk", youth account). One place
// for the rule, used by the board and the post card routes so it is never worded twice:
//   - Main needs `social.read`, exactly as before (a youth creator gets a 403 on a Main card).
//   - Youth needs the hub setting "Youth account" on (a plain 404 while it is off) and
//     `social.youth.make` (a 403 otherwise).
// The person is always `locals.rota`. These helpers throw SvelteKit's redirect or error.
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { requireCan } from './guards.js';
import { requireYouthOn, youthAccountOn } from './hub-settings.js';
import { getPost } from './social.js';
import { isAccount, type Account, type SocialPost } from '#lib/social.js';

export interface Gate {
	account: Account;
	rota: string;
	youthOn: boolean;
	canMain: boolean;
	canYouthMake: boolean;
	canYouthApprove: boolean;
}

/**
 * The account a board load opens: the asked `?account=`, else Main for anyone with
 * `social.read`, else Youth for a youth-only person (when the switch is on).
 */
export async function gateBoard(
	locals: App.Locals,
	url: URL,
	asked: string | null | undefined
): Promise<Gate> {
	const youthOn = await youthAccountOn(env.DB);
	const canMain = can(locals.roles, 'social.read');
	const canYouthMake = youthOn && can(locals.roles, 'social.youth.make');
	const account: Account =
		asked === 'youth' || (!isAccount(asked) && !canMain && canYouthMake) ? 'youth' : 'main';
	const { rota } =
		account === 'youth'
			? (await requireYouthOn(env.DB), requireCan(locals, 'social.youth.make', url))
			: requireCan(locals, 'social.read', url);
	return {
		account,
		rota,
		youthOn,
		canMain,
		canYouthMake,
		canYouthApprove: youthOn && can(locals.roles, 'social.youth.approve')
	};
}

/** The account a form says a new card belongs to (Main when it says nothing). */
export async function gateNew(
	locals: App.Locals,
	url: URL,
	asked: string | null | undefined
): Promise<{ account: Account; rota: string }> {
	if (asked === 'youth') {
		await requireYouthOn(env.DB);
		return { account: 'youth', rota: requireCan(locals, 'social.youth.make', url).rota };
	}
	return { account: 'main', rota: requireCan(locals, 'social.read', url).rota };
}

/**
 * The capability a card's account needs for the ordinary things (add, take, move, tick, save).
 * `approve` adds the approver's capability for a youth card, and `social.manage` for a Main one.
 * A card that is not there falls back to the Main rule so the action fails the way it always did.
 */
export async function gateCard(
	locals: App.Locals,
	url: URL,
	id: string,
	need: 'make' | 'approve' = 'make'
): Promise<{ post: SocialPost | null; account: Account; rota: string }> {
	const post = await getPost(env.DB, id);
	if (post?.account === 'youth') {
		await requireYouthOn(env.DB);
		const { rota } = requireCan(locals, 'social.youth.make', url);
		if (need === 'approve') requireCan(locals, 'social.youth.approve', url);
		return { post, account: 'youth', rota };
	}
	const { rota } = requireCan(locals, need === 'approve' ? 'social.manage' : 'social.read', url);
	return { post, account: 'main', rota };
}
