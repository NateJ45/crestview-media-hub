// The social desk's editable lists (the same pattern as training-links.ts). Eight lists, one
// `documents` row each (kind `social-list`, slug `social-<key>`, the whole list in `meta.items`):
//   five checklists (reel, carousel, photo-dump, event, graphic), the hook bank, caption
//   formulas and the posting rules (the policy card).
// The code lists stay as the defaults: a list with no published document, or an invalid or
// empty one, reads the code copy, so no screen is ever empty. Pure: no server imports.
//
// Default items carry FIXED ids written here in code. A post card stores the ids of the steps
// it has ticked, so a default id must never change between loads (never a position that can
// move, never a random id). Items someone adds in the editor get a permanent random id.
import {
	assignIds,
	validateItems,
	type ListField,
	type ListItem,
	type ListProblems
} from '#lib/components/content/list-editor.js';

export const SOCIAL_LIST_KIND = 'social-list';
export const MAX_SOCIAL_ITEMS = 60;

export const CHECKLIST_KEYS = ['reel', 'carousel', 'photo-dump', 'event', 'graphic'] as const;
export type ChecklistKey = (typeof CHECKLIST_KEYS)[number];
export type SocialListKey = ChecklistKey | 'hooks' | 'captions' | 'policy';

export const HOOK_FITS = [
	'any',
	'clip',
	'carousel',
	'quote',
	'photo-dump',
	'spotlight',
	'event'
] as const;

/** An item as the editor holds it: flat strings, with a permanent id. */
export type SocialItem = ListItem & Record<string, string | boolean | undefined>;

/** Everything the screens read, resolved (published over defaults, archived left out). */
export type SocialLists = {
	checklists: Record<ChecklistKey, { id: string; text: string; hint: string }[]>;
	hooks: { id: string; text: string; fits: string }[];
	captions: { id: string; title: string; shape: string; example: string }[];
	policy: { id: string; text: string; why: string }[];
};

export type SocialListDef = {
	key: SocialListKey;
	slug: string;
	title: string;
	/** One plain line for the list of lists. */
	hint: string;
	/** Where people see it. */
	where: string;
	fields: ListField[];
	itemLabel: (it: SocialItem) => string;
};

const opts = (xs: readonly string[]) => xs.map((x) => ({ value: x, label: x }));

const stepFields: ListField[] = [
	{ key: 'text', label: 'Step', type: 'text', required: true, max: 120 },
	{
		key: 'hint',
		label: 'A little help (optional)',
		type: 'textarea',
		max: 240,
		hint: 'One or two plain sentences that explain the step.'
	}
];

const checklist = (key: ChecklistKey, title: string, hint: string): SocialListDef => ({
	key,
	slug: `social-${key}`,
	title,
	hint,
	where: 'On each post card of that type, in the social planner',
	fields: stepFields,
	itemLabel: (it) => String(it.text || 'New step')
});

export const SOCIAL_LISTS: SocialListDef[] = [
	checklist('reel', 'Reel and clip checklist', 'Steps to tick before a short video goes up.'),
	checklist('carousel', 'Carousel checklist', 'Steps to tick before a swipe post goes up.'),
	checklist(
		'photo-dump',
		'Photo dump checklist',
		'Steps to tick before a set of pictures goes up.'
	),
	checklist('event', 'Event post checklist', 'Steps to tick before an event post goes up.'),
	checklist('graphic', 'Quote graphic checklist', 'Steps to tick before a quote picture goes up.'),
	{
		key: 'hooks',
		slug: 'social-hooks',
		title: 'Hook bank',
		hint: 'Opening lines to borrow when a post needs a first sentence.',
		where: 'The idea and post forms in the social planner',
		fields: [
			{ key: 'text', label: 'Opening line', type: 'text', required: true, max: 160 },
			{
				key: 'fits',
				label: 'Fits best with',
				type: 'select',
				options: opts(HOOK_FITS),
				hint: 'Any is fine if it works for every kind of post.'
			}
		],
		itemLabel: (it) => String(it.text || 'New hook')
	},
	{
		key: 'captions',
		slug: 'social-captions',
		title: 'Caption formulas',
		hint: 'Simple shapes for a caption, with an example of each.',
		where: 'The post form in the social planner',
		fields: [
			{ key: 'title', label: 'Name', type: 'text', required: true, max: 80 },
			{
				key: 'shape',
				label: 'The shape',
				type: 'textarea',
				required: true,
				max: 300,
				hint: 'The parts in order, for example: hook, one idea, next step.'
			},
			{ key: 'example', label: 'An example (optional)', type: 'textarea', max: 400 }
		],
		itemLabel: (it) => String(it.title || 'New formula')
	},
	{
		key: 'policy',
		slug: 'social-policy',
		title: 'Our posting rules',
		hint: 'The short list of rules every post follows.',
		where: 'The policy card in the social planner',
		fields: [
			{ key: 'text', label: 'Rule', type: 'text', required: true, max: 200 },
			{
				key: 'why',
				label: 'Why (optional)',
				type: 'textarea',
				max: 300,
				hint: 'One plain sentence so people know the reason.'
			}
		],
		itemLabel: (it) => String(it.text || 'New rule')
	}
];

export function socialList(key: string): SocialListDef | undefined {
	return SOCIAL_LISTS.find((l) => l.key === key);
}

export const isChecklistKey = (k: string): k is ChecklistKey =>
	(CHECKLIST_KEYS as readonly string[]).includes(k);

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

// ---------- code defaults (ids are FIXED in code: never position-derived, never random) ----------

type Step = readonly [id: string, text: string, hint?: string];

const CHECKLISTS: Record<ChecklistKey, readonly Step[]> = {
	reel: [
		[
			'reel-format',
			'Filmed upright, 9:16',
			'Hold the phone upright so it fills the screen with no black bars.'
		],
		[
			'reel-hook',
			'The hook lands in the first two seconds',
			'Start with the best moment or the opening line, not a slow lead-in.'
		],
		[
			'reel-title',
			'A short title shows on screen',
			'A few words so someone scrolling with the sound off knows what it is about.'
		],
		[
			'reel-captions',
			'Captions are on',
			'Many people watch without sound. Check the words match what is said.'
		],
		[
			'reel-safe-zone',
			'Words sit inside the safe zone',
			'Keep text away from the edges and the buttons so nothing is covered.'
		],
		['reel-steady', 'The framing is steady', 'Lean on something or use a tripod if you can.'],
		[
			'reel-next-step',
			'One clear next step',
			'Say or show one thing to do: come on Sunday, watch more, tell a friend.'
		],
		['reel-cover', 'A cover picture is chosen', 'Pick a frame that looks good in the grid.']
	],
	carousel: [
		['carousel-format', 'Slides are 4:5', 'This size fills the most room on a phone.'],
		[
			'carousel-hook',
			'The first slide is the hook',
			'It should make someone want to swipe. Few words, big and clear.'
		],
		['carousel-one-idea', 'One idea on each slide', 'If a slide needs two ideas, make two slides.'],
		[
			'carousel-readable',
			'Every slide reads easily on a phone',
			'Short lines, large text, good contrast.'
		],
		[
			'carousel-brand',
			'Same fonts and colours all the way through',
			'Use the fonts and colours from the brand kit.'
		],
		[
			'carousel-next-step',
			'The last slide is the next step',
			'Tell people what to do now: visit, join, share.'
		]
	],
	'photo-dump': [
		['photo-dump-best-first', 'The best picture goes first', 'It decides whether people swipe.'],
		[
			'photo-dump-mix',
			'A mix of wide and close pictures',
			'Wide ones set the scene, close ones show the moment.'
		],
		[
			'photo-dump-cleared',
			'Only pictures cleared in the media library',
			'If a picture is not marked ready there, leave it out.'
		],
		[
			'photo-dump-faces',
			'Faces only of people cleared to be shown',
			'When in doubt, shoot hands, backs and the room instead.'
		],
		['photo-dump-no-child-names', 'No child is named', 'Not in the words, not in the tags.'],
		['photo-dump-caption', 'A short caption with one next step']
	],
	event: [
		['event-what', 'It says what the event is'],
		['event-when', 'It says the day and the time'],
		['event-where', 'It says where, with the address or room'],
		['event-who', 'It says who it is for'],
		[
			'event-join',
			'It says how to join or sign up',
			'A link, a word to say, or just "come along".'
		],
		['event-picture', 'One clear picture', 'A picture from the library, or a simple graphic.']
	],
	graphic: [
		[
			'graphic-short',
			'A short line from the message',
			'Pick one sentence that stands alone. Cut anything it does not need.'
		],
		[
			'graphic-reference',
			'The Bible reference is on it',
			'Check the verse and the reference match.'
		],
		[
			'graphic-readable',
			'Easy to read on a phone',
			'Hold it at arm’s length. If you squint, make the text bigger.'
		],
		['graphic-fonts', 'Our fonts and colours', 'Use the brand kit.'],
		['graphic-credit', 'The speaker is credited if the words are theirs']
	]
};

const HOOKS: readonly (readonly [id: string, text: string, fits: string])[] = [
	['hook-together', 'You do not have to have it all together to come on Sunday.', 'any'],
	['hook-monday', 'What if Monday could feel a little lighter?', 'any'],
	['hook-tired', 'Tired is allowed. Here is something that helped me.', 'quote'],
	['hook-first-time', 'Walking into a church for the first time? Here is what happens.', 'clip'],
	['hook-small', 'Small things done with love still matter.', 'photo-dump'],
	['hook-question', 'Have you ever wondered if God really notices the little things?', 'quote'],
	['hook-behind', 'Here is what happens before the first song on Sunday.', 'clip'],
	['hook-person', 'Meet Sam, who has served in our kitchen for ten years.', 'spotlight'],
	['hook-saturday', 'No plans this Saturday? Come and join us.', 'event'],
	['hook-swipe', 'Three things we learned this week. Swipe to see them.', 'carousel']
];

const CAPTIONS: readonly (readonly [id: string, title: string, shape: string, example: string])[] =
	[
		[
			'caption-hook-idea-step',
			'Hook, one idea, next step',
			'Open with the hook. Share one idea in a sentence or two. End with one thing to do next.',
			'You do not have to have it all together to come on Sunday. We meet at 9:30, there is coffee, and the seats are never reserved. Come as you are this week.'
		],
		[
			'caption-story-truth-invite',
			'Story, truth, invitation',
			'Tell a very short story. Say the truth it points to. Invite people in.',
			'Pat ran out of time on Saturday and brought snacks from the shop. The kids did not mind at all. Grace works like that, and there is plenty of it. Join us on Sunday.'
		],
		[
			'caption-question-answer-step',
			'Question, answer, next step',
			'Ask a question people really have. Give a plain answer. Point to where to learn more.',
			'Is it okay to doubt? Yes. Many people in the Bible did, and God met them there. Our Wednesday group is a good place to ask. Details are in the link.'
		]
	];

const POLICY: readonly (readonly [id: string, text: string, why?: string])[] = [
	[
		'policy-no-child-names',
		'Never name a child.',
		'Children’s names stay private, in words and in tags.'
	],
	[
		'policy-cleared-pictures',
		'Use only pictures cleared in the media library.',
		'Ready means the release is in hand and someone has approved it.'
	],
	[
		'policy-christ-centre',
		'Christ at the centre, not us.',
		'Posts point to Jesus and to the people we serve, not to the team.'
	],
	[
		'policy-views',
		'Views and shares matter more than likes.',
		'A post that reaches someone new does more than one that collects taps.'
	],
	[
		'policy-reply-kindly',
		'Reply kindly, or not at all.',
		'If a comment is unkind, do not argue. Tell a coordinator.'
	],
	['policy-weekly', 'Post at least once a week.', 'A steady rhythm helps people remember us.'],
	[
		'policy-ask-first',
		'Ask before filming someone close up.',
		'A quick yes in person is always worth it.'
	],
	[
		'policy-no-mocking',
		'Nothing that mocks anyone.',
		'Not people, not other churches, not jokes at someone’s expense.'
	]
];

export function defaultItems(key: SocialListKey): SocialItem[] {
	if (isChecklistKey(key))
		return CHECKLISTS[key].map(([id, text, hint]) => ({ id, text, hint: hint ?? '' }));
	if (key === 'hooks') return HOOKS.map(([id, text, fits]) => ({ id, text, fits }));
	if (key === 'captions')
		return CAPTIONS.map(([id, title, shape, example]) => ({ id, title, shape, example }));
	return POLICY.map(([id, text, why]) => ({ id, text, why: why ?? '' }));
}

// ---------- editor items to what the screens use ----------

const live = (items: SocialItem[]) => items.filter((i) => !i.archived);

export const checklistOf = (items: SocialItem[]) =>
	live(items).map((i) => ({ id: i.id, text: str(i.text), hint: str(i.hint) }));

export const hooksOf = (items: SocialItem[]) =>
	live(items).map((i) => {
		const fits = str(i.fits);
		return {
			id: i.id,
			text: str(i.text),
			fits: (HOOK_FITS as readonly string[]).includes(fits) ? fits : 'any'
		};
	});

export const captionsOf = (items: SocialItem[]) =>
	live(items).map((i) => ({
		id: i.id,
		title: str(i.title),
		shape: str(i.shape),
		example: str(i.example)
	}));

export const policyOf = (items: SocialItem[]) =>
	live(items).map((i) => ({ id: i.id, text: str(i.text), why: str(i.why) }));

// ---------- reading and checking a stored list ----------

/** Keeps only the known keys, trims text, gives every item a permanent, unique id. */
export function cleanItems(key: SocialListKey, raw: unknown): SocialItem[] {
	const def = socialList(key);
	if (!def || !Array.isArray(raw)) return [];
	const cleaned = raw
		.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object')
		.slice(0, MAX_SOCIAL_ITEMS)
		.map((r) => {
			const it: SocialItem = { id: str(r.id) || '' };
			for (const f of def.fields) it[f.key] = str(r[f.key]);
			if (r.archived === true) it.archived = true;
			return it;
		});
	const withIds = assignIds(cleaned);
	const seen = new Set<string>();
	return withIds.map((it) => {
		if (!seen.has(it.id)) return (seen.add(it.id), it);
		const id = `${key}-${seen.size + 1}-${Math.random().toString(36).slice(2, 8)}`;
		seen.add(id);
		return { ...it, id };
	});
}

export type SocialCheck =
	{ ok: true; items: SocialItem[] } | { ok: false; problems: ListProblems; message: string };

/** Server-side check before a save. Needs at least one live item. */
export function validateSocialItems(key: SocialListKey, raw: unknown): SocialCheck {
	const def = socialList(key);
	if (!def) return { ok: false, problems: {}, message: 'That list does not exist.' };
	const items = cleanItems(key, raw);
	if (!live(items).length)
		return {
			ok: false,
			problems: {},
			message: 'Keep at least one item in the list. Archive the rest instead of all of them.'
		};
	const problems = validateItems(items, def.fields);
	return Object.keys(problems).length
		? {
				ok: false,
				problems,
				message: 'Some of these need another look. The problems are beside the fields.'
			}
		: { ok: true, items };
}

/** The items stored in a document's meta, or null when it is missing or does not pass. */
export function readSocialItems(key: SocialListKey, meta: unknown): SocialItem[] | null {
	const raw = (meta as { items?: unknown } | null)?.items;
	const r = validateSocialItems(key, raw);
	return r.ok ? r.items : null;
}

/** Published metas (by list key) over the code defaults. Never empty, never throws. */
export function readSocialLists(published: Partial<Record<SocialListKey, unknown>>): SocialLists {
	const items = (key: SocialListKey) => readSocialItems(key, published[key]) ?? defaultItems(key);
	const checklists = Object.fromEntries(
		CHECKLIST_KEYS.map((k) => [k, checklistOf(items(k))])
	) as SocialLists['checklists'];
	return {
		checklists,
		hooks: hooksOf(items('hooks')),
		captions: captionsOf(items('captions')),
		policy: policyOf(items('policy'))
	};
}

/** The code defaults on their own (fixture mode, tests, a database error). */
export const DEFAULT_SOCIAL_LISTS: SocialLists = readSocialLists({});
