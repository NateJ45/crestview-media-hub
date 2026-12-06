// Shoot templates (docs/REFERENCE.md "Shoot board", docs/SHOOT-DAY-PLAN.md part 4): "Start from a
// template" on Post a shoot fills the form with a name, a kind, a shot list and the tricky bits.
// One `documents` row, kind `shoot-template`, slug `shoot-templates`, the whole list in
// `meta.items`, edited at /admin/content/shoot-templates with ListEditor (`shoots.manage`).
// Readers get the PUBLISHED list over the code defaults below (an unsaved, archived or invalid
// list never empties the picker). Picking one only fills the form: nothing is linked afterwards.
//
// Pure: no server imports. Generic words only: no names, places or dates (the leader adds them).
import {
	assignIds,
	validateItems,
	type ListField,
	type ListItem,
	type ListProblems
} from '#lib/components/content/list-editor.js';
import { SHOOT_KINDS, KIND_WORDS, type ShootKind } from './shoots.js';
import { SITUATIONS, cleanSituations, type SituationKey } from './shot-list.js';

export const SHOOT_TEMPLATE_KIND = 'shoot-template';
export const SHOOT_TEMPLATE_SLUG = 'shoot-templates';
export const SHOOT_TEMPLATE_TITLE = 'Shoot templates';
export const MAX_TEMPLATES = 30;
export const TEMPLATE_LIMITS = { name: 80, brief: 4000 };

/** A stored item, as ListEditor edits it (flat: one checkbox per tricky bit, keyed by its key). */
export type ShootTemplateItem = ListItem & {
	name?: string;
	kind?: string;
	brief?: string;
	[situation: string]: unknown;
};

/** What the Post a shoot form takes. */
export interface ShootTemplate {
	id: string;
	name: string;
	kind: ShootKind;
	brief: string;
	situations: SituationKey[];
}

export const SHOOT_TEMPLATE_FIELDS: ListField[] = [
	{
		key: 'name',
		label: 'Name',
		hint: 'What the leader picks: "Christmas Eve and candlelight".',
		type: 'text',
		required: true,
		max: TEMPLATE_LIMITS.name
	},
	{
		key: 'kind',
		label: 'Photo, video or both',
		type: 'select',
		required: true,
		options: SHOOT_KINDS.map((k) => ({ value: k, label: KIND_WORDS[k] }))
	},
	{
		key: 'brief',
		label: 'Shot list',
		hint: 'The shot list the form starts with. Headings end in a colon ("Fellowship 4:00:"), shots start with Photo:, Video:, Both: or Detail:, a ! marks a must-have, and words in brackets are a quiet note.',
		type: 'textarea',
		max: TEMPLATE_LIMITS.brief
	},
	...SITUATIONS.map((s): ListField => ({
		key: s.key,
		label: `Tricky: ${s.label}`,
		hint: s.hint,
		type: 'checkbox'
	}))
];

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const live = <T extends ListItem>(items: T[]) => items.filter((i) => !i.archived);

/** The built-in templates: generic words, nothing about a person or a place. */
export function defaultShootTemplates(): ShootTemplateItem[] {
	return [
		{
			id: 'christmas-eve',
			name: 'Christmas Eve and candlelight',
			kind: 'both',
			brief: [
				'Before the service 4:00:',
				'Photo: The welcome table and the room as people arrive',
				'Detail: The tree, the decorations and the candles waiting to be lit',
				'Both: People greeting each other at the door',
				'',
				'Fellowship 4:30:',
				'! Photo: Candids of families and children (get down to eye level)',
				'Photo: The tables and the food (wide, then close)',
				'Video: Short clips of the room (ten seconds each, hold steady)',
				'',
				'Service 6:00:',
				'! Both: The candles being lit and passed along (very low light, no flash)',
				'! Video: The congregation singing a carol',
				'Photo: The readers and the pastor (from the side aisle)',
				'Detail: Hands holding candles',
				'Photo: A wide shot of the full room with the candles lit',
				'',
				'After the service 7:30:',
				'Photo: People leaving, smiling',
				'Detail: The empty room, candles and greenery'
			].join('\n'),
			'low-light': true,
			candlelight: true,
			candids: true,
			food: true
		},
		{
			id: 'easter',
			name: 'Easter service',
			kind: 'both',
			brief: [
				'Arrival 9:00:',
				'Photo: People arriving in their best (doors and the walk in)',
				'Detail: Flowers, the cross and the table',
				'',
				'Service 9:30:',
				'! Photo: A wide shot of the full sanctuary',
				'! Video: The congregation singing',
				'Photo: The readers and the pastor',
				'Detail: Hands, children, the bulletin',
				'',
				'After 11:00:',
				'Photo: Families and friends outside (candids, group photos if asked)',
				'Photo: Children with the flowers'
			].join('\n'),
			candids: true,
			stage: true
		},
		{
			id: 'baptism',
			name: 'Baptism',
			kind: 'both',
			brief: [
				'Before:',
				'Photo: The font or pool and the room set up',
				'Detail: Towels, the water, the certificate',
				'',
				'The baptism:',
				'! Photo: The moment of baptism (be quiet and keep the shutter soft)',
				'! Video: The whole baptism from one steady angle',
				'Photo: The family watching (from the side)',
				'Detail: Hands, water, the pastor and the person',
				'',
				'After:',
				'Photo: The person with family and friends',
				'Photo: The group with the pastor (ask first)'
			].join('\n'),
			candids: true
		},
		{
			id: 'fellowship-meal',
			name: 'Fellowship meal',
			kind: 'photo',
			brief: [
				'Setting up:',
				'Photo: The tables set and the room before people arrive',
				'Detail: Place settings, centrepieces, the serving line',
				'',
				'The meal:',
				'! Photo: Candids of people talking and laughing (wait for the moment)',
				'Photo: The serving line and the food (wide, then close)',
				'Photo: Children and older friends together',
				'',
				'Wrapping up:',
				'Photo: A wide shot of the full room',
				'Photo: The helpers and the cooks (ask first)'
			].join('\n'),
			candids: true,
			food: true,
			'low-light': true
		},
		{
			id: 'concert',
			name: 'Concert',
			kind: 'both',
			brief: [
				'Rehearsal:',
				'Photo: The band and singers warming up',
				'Detail: Instruments, music stands, cables',
				'',
				'Performance:',
				'! Video: Each piece from one steady wide angle',
				'! Photo: The performers on stage (watch for lights)',
				'Photo: The audience listening',
				'Detail: Hands on instruments',
				'',
				'After:',
				'Photo: The performers with the audience',
				'Photo: A wide shot of the room as people leave'
			].join('\n'),
			stage: true,
			'low-light': true
		}
	];
}

/** Keeps only the known keys, trims text, gives every item a permanent id. */
export function cleanTemplateItems(raw: unknown): ShootTemplateItem[] {
	if (!Array.isArray(raw)) return [];
	const cleaned = raw
		.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object')
		.slice(0, MAX_TEMPLATES)
		.map((r) => {
			const it: ShootTemplateItem = { id: str(r.id) };
			for (const f of SHOOT_TEMPLATE_FIELDS) {
				if (f.type === 'checkbox') {
					if (r[f.key] === true) it[f.key] = true;
				} else if (f.key === 'brief') {
					it.brief = String(r.brief ?? '')
						.replace(/\r\n/g, '\n')
						.trim();
				} else it[f.key] = str(r[f.key]);
			}
			if (r.archived === true) it.archived = true;
			return it;
		});
	const seen = new Set<string>();
	return assignIds(cleaned).map((it) => {
		if (!seen.has(it.id)) return (seen.add(it.id), it);
		const id = `template-${seen.size + 1}-${Math.random().toString(36).slice(2, 8)}`;
		seen.add(id);
		return { ...it, id };
	});
}

export type ShootTemplateCheck =
	{ ok: true; items: ShootTemplateItem[] } | { ok: false; problems: ListProblems; message: string };

/** The server's check before a save. An empty list is allowed: the picker then offers the built-in ones. */
export function validateTemplateItems(raw: unknown): ShootTemplateCheck {
	if (!Array.isArray(raw))
		return { ok: false, problems: {}, message: 'The list did not arrive. Try again.' };
	const items = cleanTemplateItems(raw);
	const problems = validateItems(items, SHOOT_TEMPLATE_FIELDS);
	return Object.keys(problems).length
		? {
				ok: false,
				problems,
				message: 'Some of these need another look. The problems are beside the fields.'
			}
		: { ok: true, items };
}

/** A stored list, or null when it is missing or not valid. */
export function readTemplateItems(meta: unknown): ShootTemplateItem[] | null {
	const raw = (meta as { items?: unknown } | null)?.items;
	if (!Array.isArray(raw)) return null;
	const checked = validateTemplateItems(raw);
	return checked.ok ? checked.items : null;
}

/** Items as the form takes them: live ones with a name, in the editor's order. */
export function toTemplates(items: ShootTemplateItem[]): ShootTemplate[] {
	return live(items)
		.map((i) => ({
			id: i.id,
			name: str(i.name),
			kind: (SHOOT_KINDS as readonly string[]).includes(str(i.kind))
				? (str(i.kind) as ShootKind)
				: 'both',
			brief: String(i.brief ?? ''),
			situations: cleanSituations(SITUATIONS.filter((s) => i[s.key] === true).map((s) => s.key))
		}))
		.filter((t) => t.name);
}

/** The templates readers get: the published list, or the built-in ones when it is missing, invalid or empty. */
export function resolveTemplates(meta: unknown): ShootTemplate[] {
	const items = meta === undefined ? null : readTemplateItems(meta);
	const list = items ? toTemplates(items) : [];
	return list.length ? list : toTemplates(defaultShootTemplates());
}
