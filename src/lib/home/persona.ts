// Which kind of home a person gets, and in what order its modules come (the plan's "Each
// persona's home, top to bottom"). Pure. Permission is never decided here: a persona only
// orders what the person already may see. Capabilities come from `can`, never role names.
import { can } from '#lib/capabilities.js';
import type { HomePerson, ModuleId, Persona } from './types.js';

const team = (p: HomePerson, id: string) => p.teams.find((t) => t.team === id);

/**
 * A coordinator or admin (`rota.read`) gets the coordinator home. Otherwise by team: AV and
 * Creative together, AV, Creative with Sundays (photo or video, derived), Creative without
 * (a social poster: a stored Creative row, no Photo or Video slot or Training mark), Youth
 * social only, or anyone else (no teams yet).
 */
export function personaOf(p: HomePerson): Persona {
	if (can(p.roles, 'rota.read')) return 'coordinator';
	const av = team(p, 'av');
	const creative = team(p, 'creative');
	if (av && creative) return 'avCreative';
	if (av) return 'av';
	if (creative) return creative.derived ? 'creative' : 'social';
	if (team(p, 'youth')) return 'youth';
	return 'other';
}

/** Does this person have Sundays of their own (AV, or Creative with a Photo or Video job)? */
export function hasSundays(p: HomePerson): boolean {
	return p.teams.some((t) => (t.team === 'av' || t.team === 'creative') && t.derived);
}

/**
 * The phone order per persona (desktop puts the first two side by side, the rest in the grid).
 * Ids with no module registered yet (resume, note, invite: steps 4b and 4c) are skipped, so a
 * later step adds its module to the registry and nothing here changes.
 */
const BASE: Record<Persona, readonly ModuleId[]> = {
	av: [
		'greeting',
		'next',
		'resume',
		'new-since',
		'chat',
		'team-week',
		'help',
		'invite',
		'note',
		'together',
		'set-up'
	],
	creative: [
		'greeting',
		'next',
		'creative',
		'help',
		'team-week',
		'resume',
		'new-since',
		'chat',
		'invite',
		'note',
		'together',
		'set-up'
	],
	social: [
		'greeting',
		'creative',
		'help',
		'team-week',
		'resume',
		'new-since',
		'chat',
		'invite',
		'note',
		'together',
		'set-up'
	],
	avCreative: [
		'greeting',
		'next',
		'resume',
		'new-since',
		'chat',
		'team-week',
		'help',
		'invite',
		'note',
		'together',
		'set-up'
	],
	youth: ['greeting', 'resume', 'new-since', 'note'],
	coordinator: [
		'greeting',
		'next',
		'new-since',
		'chat',
		'note',
		'team-week',
		'together',
		'resume',
		'help',
		'set-up'
	],
	other: ['greeting', 'next', 'new-since', 'chat', 'set-up']
};

/**
 * Shelved 2026-12-06 (Nathan: the home says what you need for Sunday, nothing else): the Pray
 * now band, "Your team this week" and "This month together" are built but never drawn. Their
 * modules, views and tests stay; taking an id out of this list brings its card back.
 */
export const SHELVED_HOME: readonly ModuleId[] = ['pray', 'team-week', 'together'];

/** The two quiet rows that close every home: the day's prayer, then the help door. */
const QUIET_LAST: readonly ModuleId[] = ['faith', 'help'];

/**
 * "Go to" (2026-12-06, Nathan: home is the front door to the whole hub): the tiles for every
 * place in the person's menu, in every persona's home. Since the flow audit (2026-12-11) they
 * come after the personal blocks (the next Sunday, the Creative rows, New since, chat), just
 * above the quiet rows, so they never push what is new for you down the page; and they are not
 * drawn under 1024px at all, where the phone bar and its More sheet already list every place
 * (the retired module home, `wide-only`).
 */
function withPlaces(ids: ModuleId[]): ModuleId[] {
	const at = ids.findIndex((id) => QUIET_LAST.includes(id) || id === 'set-up');
	return at < 0 ? [...ids, 'places'] : [...ids.slice(0, at), 'places', ...ids.slice(at)];
}

function withFaith(ids: readonly ModuleId[]): ModuleId[] {
	const kept = ids.filter((id) => !SHELVED_HOME.includes(id) && !QUIET_LAST.includes(id));
	const tail = ['faith', ...(ids.includes('help') ? ['help'] : [])] as ModuleId[];
	// "Get set up" stays the very last card.
	const at = kept.indexOf('set-up');
	return at < 0 ? [...kept, ...tail] : [...kept.slice(0, at), ...tail, ...kept.slice(at)];
}

/** Sunday mode's four phase modules: each draws only in its own phase. */
const SUNDAY_IDS = ['sunday-eve', 'sunday-arrive', 'sunday-during', 'sunday-after'] as const;

/** Sunday mode leads every home: it sits right under the greeting, and draws only on a service day. */
export const ORDERS = Object.fromEntries(
	Object.entries(BASE).map(([persona, ids]) => [
		persona,
		// The quiet rows (the day's prayer, the help door) close the page, above "Get set up".
		withPlaces(withFaith(ids)).flatMap((id) =>
			id === 'greeting' ? [id, 'shoot-day', ...SUNDAY_IDS] : [id]
		)
	])
) as unknown as Record<Persona, readonly ModuleId[]>;

/** During a live run home shows only these (the plan's "Never cross on home"). */
export const LIVE_MODULES: readonly ModuleId[] = ['greeting', 'next', 'help', ...SUNDAY_IDS];

/**
 * Modules 3, 4, 5 and 8 (resume, note, new since, invitations) fold away while someone is on
 * duty that morning and in every `during` phase. By registry key, so it holds when 4b and 4c
 * land their modules. Modules that do not exist yet are simply never in the list to hide.
 */
export const HIDDEN_ON_DAY: readonly ModuleId[] = [
	'resume',
	'note',
	'new-since',
	'invite',
	'chat',
	'pray'
];

/** Everything but these folds away for someone on duty while the service is on. */
export const KEPT_ON_DUTY_DURING: readonly ModuleId[] = ['greeting', 'places', ...SUNDAY_IDS];
