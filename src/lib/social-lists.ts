// The social desk's editable lists (the same pattern as training-links.ts). Eleven lists, one
// `documents` row each (kind `social-list`, slug `social-<key>`, the whole list in `meta.items`):
//   five checklists (reel, carousel, photo-dump, event, graphic), the hook bank, caption
//   formulas and the posting rules (the policy card), plus the format library and the playbook
//   (audiences and voice).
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
export type YouthListKey = 'youth-check' | 'youth-hooks' | 'youth-worry';
export const YOUTH_LIST_KEYS: readonly YouthListKey[] = [
	'youth-check',
	'youth-hooks',
	'youth-worry'
];
export type SocialListKey =
	ChecklistKey | YouthListKey | 'hooks' | 'captions' | 'policy' | 'formats' | 'audiences' | 'voice';
export const isYouthListKey = (k: string): k is YouthListKey =>
	(YOUTH_LIST_KEYS as readonly string[]).includes(k);

/** The board formats a library format can fit (the same keys as PostFormat in social.ts). */
export const FORMAT_FITS = [
	'quote',
	'clip',
	'carousel',
	'photo-dump',
	'spotlight',
	'event',
	'other'
] as const;

/** The drawn example kinds (FormatSketch.svelte draws one of each). */
export const DRAWING_KINDS = [
	'photo-grid',
	'upright-video',
	'slides',
	'quote-card',
	'text-loop',
	'portrait'
] as const;
export type DrawingKind = (typeof DRAWING_KINDS)[number];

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
	formats: LibraryFormat[];
	audiences: { id: string; title: string; who: string; need: string }[];
	voice: { id: string; text: string; example: string }[];
	/** The youth account's lists (only drawn while the Youth account setting is on). */
	youthCheck: { id: string; text: string; hint: string }[];
	youthHooks: { id: string; text: string; fits: string }[];
	youthWorry: { id: string; text: string; hint: string }[];
};

/** One format in the library: how to make a kind of post, with a drawn example. */
export type LibraryFormat = {
	id: string;
	title: string;
	/** The board format it fits (a PostFormat key). */
	fits: string;
	drawing: DrawingKind;
	recipe: string;
	/** One shot per entry. */
	shots: string[];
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
	/** A youth list: edited with `social.youth.approve`, and a 404 while the switch is off. */
	youth?: boolean;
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
	},
	{
		key: 'formats',
		slug: 'social-formats',
		title: 'Format library',
		hint: 'How to make each kind of post: a drawn example, a short recipe and a shot list.',
		where: 'The Formats page of the social desk',
		fields: [
			{ key: 'title', label: 'Name', type: 'text', required: true, max: 80 },
			{
				key: 'fits',
				label: 'Board format it fits',
				type: 'select',
				options: opts(FORMAT_FITS),
				hint: 'The kind of card "Plan one this week" adds.'
			},
			{
				key: 'drawing',
				label: 'Drawn example',
				type: 'select',
				options: opts(DRAWING_KINDS),
				hint: 'Which little picture shows beside it.'
			},
			{
				key: 'recipe',
				label: 'The recipe',
				type: 'textarea',
				required: true,
				max: 500,
				hint: 'Two to four short lines on how to make it.'
			},
			{
				key: 'shots',
				label: 'Shot list',
				type: 'textarea',
				max: 800,
				hint: 'One shot per line.'
			}
		],
		itemLabel: (it) => String(it.title || 'New format')
	},
	{
		key: 'audiences',
		slug: 'social-audiences',
		title: 'Who we speak to',
		hint: 'The people our posts are for, and what each needs from us.',
		where: 'The Playbook page of the social desk',
		fields: [
			{ key: 'title', label: 'Who', type: 'text', required: true, max: 80 },
			{ key: 'who', label: 'A line about them', type: 'textarea', max: 240 },
			{ key: 'need', label: 'What they need from us', type: 'textarea', max: 300 }
		],
		itemLabel: (it) => String(it.title || 'New audience')
	},
	{
		key: 'voice',
		slug: 'social-voice',
		title: 'Our voice',
		hint: 'How our posts sound, with a plain example of each.',
		where: 'The Playbook page of the social desk',
		fields: [
			{ key: 'text', label: 'The habit', type: 'text', required: true, max: 120 },
			{ key: 'example', label: 'An example (optional)', type: 'textarea', max: 300 }
		],
		itemLabel: (it) => String(it.text || 'New habit')
	}
];

/**
 * The youth account's three lists. Kept apart from SOCIAL_LISTS so the Main lists screens read
 * exactly what they did: the checklist every youth card ticks (whatever its format), the youth
 * hook bank, and the "Something worrying?" steps (plain lines, roles never names, no form).
 */
export const YOUTH_LISTS: SocialListDef[] = [
	{
		key: 'youth-check',
		slug: 'social-youth-check',
		title: 'Youth checklist',
		hint: 'Steps every youth post ticks before an adult approves it.',
		where: 'Every youth post card',
		youth: true,
		fields: stepFields,
		itemLabel: (it) => String(it.text || 'New step')
	},
	{
		key: 'youth-hooks',
		slug: 'social-youth-hooks',
		title: 'Youth hook bank',
		hint: 'Opening lines to borrow for a youth post.',
		where: 'The youth idea and post forms',
		youth: true,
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
		key: 'youth-worry',
		slug: 'social-youth-worry',
		title: 'Something worrying?',
		hint: 'What to do if a comment or message worries you. Roles, never names.',
		where: 'The youth board',
		youth: true,
		fields: stepFields,
		itemLabel: (it) => String(it.text || 'New step')
	}
];

/** Every list the editors know, Main then youth. */
export const ALL_SOCIAL_LISTS: SocialListDef[] = [...SOCIAL_LISTS, ...YOUTH_LISTS];

export function socialList(key: string): SocialListDef | undefined {
	return ALL_SOCIAL_LISTS.find((l) => l.key === key);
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

const YOUTH_CHECK: readonly Step[] = [
	['ycheck-location', 'Location tag is off', 'No place tag, and no place named in the words.'],
	[
		'ycheck-after',
		'Posted after the event, not during',
		'Wait until everyone has gone home so nobody can be found live.'
	],
	[
		'ycheck-identity',
		'No school, uniform, logo, street, house number, car plate or routine',
		'Look at the edges of the picture and read the caption once more.'
	],
	['ycheck-names', 'First names only, and no tags', 'Nobody is tagged. Adults and students alike.'],
	['ycheck-yes', 'Everyone on camera said yes on the day', 'If someone is unsure, leave them out.'],
	[
		'ycheck-music',
		'Music from the app\u2019s own library, and its words checked',
		'Pick from the app\u2019s own sounds and read the lyrics before you use one.'
	],
	[
		'ycheck-13',
		'Nothing outside the 13 and up line',
		'No bad language, stunts, drink or drugs, in sight or in the words.'
	],
	[
		'ycheck-tiktok',
		'On TikTok: Duet, Stitch and downloads are off',
		'Check the post settings before it goes up. Skip this line for an Instagram-only post.'
	],
	[
		'ycheck-comments',
		'Comments are on, with filters',
		'Turn the comment filters on before it goes up.'
	],
	[
		'ycheck-dm',
		'No reply goes to a student as a private message',
		'Answer in the comments, where an adult can see it.'
	]
];

const YOUTH_HOOKS: readonly (readonly [id: string, text: string, fits: string])[] = [
	['yhook-night', 'Youth night in thirty seconds. Which part was your favourite?', 'clip'],
	['yhook-recap', 'Here is what happened when we all piled into one room.', 'photo-dump'],
	['yhook-poll', 'Quick poll: pizza first or games first?', 'any'],
	['yhook-box', 'Ask us anything about faith. The question box is open.', 'any'],
	['yhook-trivia', 'Bible trivia time. Can you get all three?', 'carousel'],
	['yhook-serve', 'We spent Saturday helping a neighbour. Here is how it went.', 'event'],
	['yhook-welcome', 'New here? This is what a Wednesday night looks like.', 'clip'],
	['yhook-kind', 'Say something kind to a friend today. Then tell us how it went.', 'quote']
];

const YOUTH_WORRY: readonly Step[] = [
	[
		'yworry-no-reply',
		'Do not reply',
		'Leave the comment or message alone for now. Replying can make it worse.'
	],
	[
		'yworry-screenshot',
		'Take a screenshot if you can',
		'If it is a sexual picture of anyone under 18, do not save or send it. Tell an adult straight away.'
	],
	[
		'yworry-tell',
		'Tell the account lead or the church\u2019s child protection lead the same day',
		'Say what you saw and where. A role is enough, you do not need a name.'
	],
	[
		'yworry-danger',
		'If someone is in danger right now, call 911 first',
		'Then tell an adult leader.'
	],
	[
		'yworry-secret',
		'Adults never promise to keep a worry secret',
		'Everyone is told this up front, so nobody is surprised.'
	]
];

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

type FormatRow = readonly [
	id: string,
	title: string,
	fits: string,
	drawing: DrawingKind,
	recipe: string,
	shots: readonly string[]
];

const FORMAT_ROWS: readonly FormatRow[] = [
	[
		'fmt-photo-dump',
		'Photo dump',
		'photo-dump',
		'photo-grid',
		'Six to ten of the best pictures from one Sunday or event, real and unposed. Lead with the strongest picture. A short caption that says what it felt like to be there.',
		[
			'A wide of the room before it fills',
			'Hands: coffee, a handshake, a page turned',
			'Small groups talking, faces only with a release on file',
			'One detail nobody else noticed',
			'The room full, from the back',
			'The doors at the end, people leaving together'
		]
	],
	[
		'fmt-encouragement',
		'Encouragement over a real face',
		'quote',
		'quote-card',
		'One line of hope (a verse or a line from Sunday) over a real photo of our people or our place, never stock. Big plain text, kept inside the safe zone.',
		[
			'A calm upright picture with empty space at the top or bottom for words',
			'Soft window light on a face or the room',
			'Our building or street at a quiet hour'
		]
	],
	[
		'fmt-spotlight',
		'Volunteer or ministry spotlight',
		'spotlight',
		'portrait',
		'One person, in their own words, for 30 to 60 seconds: what they do, why they keep coming back. Ask first, and get their OK on the cut before it goes out.',
		[
			'Them at work, upright, waist up',
			'A close detail of their hands on the job',
			'Them saying one sentence to camera',
			'A wide that shows where they serve'
		]
	],
	[
		'fmt-scripture-loop',
		'Scripture loop',
		'clip',
		'text-loop',
		'Five to seven seconds of quiet, dark footage with a short list of verses in white text, cut so the end flows back into the start. People watch it twice.',
		[
			'Slow footage of candles, rain on a window or the empty room',
			'Steady, on a tripod or a ledge',
			'No faces needed'
		]
	],
	[
		'fmt-worship-crowd',
		'Worship from the crowd',
		'clip',
		'upright-video',
		"Shot upright from among the people, not the stage camera. Catch one quiet moment and one loud one, use the stream's sound, add the words of the song on screen.",
		[
			'Upright, from the middle of the room, steady',
			'A quiet verse and a big chorus',
			"Hands and backs of heads, never a child's face without the OK",
			'Ten seconds wide, ten seconds closer'
		]
	],
	[
		'fmt-event-carousel',
		'Event carousel',
		'event',
		'slides',
		'A story first, the details last. Slide one is the hook, the middle slides show what it is like, the last slide says what, when, where and how to come.',
		[
			'Pictures from last time this event ran',
			'One picture of the place it happens',
			'A simple last slide with the details'
		]
	],
	[
		'fmt-sermon-clip',
		'Full-frame sermon clip',
		'clip',
		'upright-video',
		"Thirty to ninety seconds of one idea from Sunday, cropped to fill the upright screen, speaker waist up, captions on, a hook line at the top. A separate square cover for the grid. Needs the preacher's OK.",
		[
			"Mark the start and end on the week's sermon panel",
			'Pick a moment that makes sense with no context',
			'Check the words on screen stay clear of the buttons'
		]
	],
	[
		'fmt-greeter-chat',
		'Greeter chat',
		'spotlight',
		'portrait',
		'A friendly two-minute chat at the door, cut to about thirty seconds. One light question, a real answer, a smile. Unscripted beats polished.',
		[
			'Upright, at the door, with the welcome behind them',
			'One easy question, asked off camera',
			'A second take if the first is stiff'
		]
	]
];

const AUDIENCES: readonly (readonly [id: string, title: string, who: string, need: string])[] = [
	[
		'aud-congregation',
		'Our congregation',
		'People who come on Sundays.',
		'To see their church, feel part of it and know what is coming up.'
	],
	[
		'aud-strangers',
		'People who do not know us yet',
		'Most views come from people the app chooses, not followers.',
		'A reason to stop: a real question of everyday life, answered with hope, in plain words.'
	],
	[
		'aud-neighbours',
		'Our neighbours',
		'People nearby checking whether the church is alive and friendly.',
		'Real faces, a warm welcome and one clear way to visit.'
	]
];

const VOICE: readonly (readonly [id: string, text: string, example: string])[] = [
	[
		'voice-plain',
		'Plain words, no church jargon',
		'"Come as you are" beats "join us for corporate worship".'
	],
	[
		'voice-warm',
		'Warm and honest, not polished',
		'A real photo from Sunday beats a stock picture.'
	],
	[
		'voice-life',
		'Faith meets everyday life',
		'Worry, family, money, loneliness, forgiveness: where Sunday meets Monday.'
	],
	['voice-one', 'One idea per post', 'If it needs two captions, it is two posts.'],
	[
		'voice-next',
		'One clear next step',
		'A time to come, a link, or a word to comment. Never three.'
	],
	[
		'voice-dignity',
		'Everyone keeps their dignity',
		'No child named, no one caught off guard, nothing a person would not want shared.'
	]
];

export function defaultItems(key: SocialListKey): SocialItem[] {
	if (key === 'formats')
		return FORMAT_ROWS.map(([id, title, fits, drawing, recipe, shots]) => ({
			id,
			title,
			fits,
			drawing,
			recipe,
			shots: shots.join('\n')
		}));
	if (key === 'audiences')
		return AUDIENCES.map(([id, title, who, need]) => ({ id, title, who, need }));
	if (key === 'voice') return VOICE.map(([id, text, example]) => ({ id, text, example }));
	if (isChecklistKey(key))
		return CHECKLISTS[key].map(([id, text, hint]) => ({ id, text, hint: hint ?? '' }));
	if (key === 'youth-check')
		return YOUTH_CHECK.map(([id, text, hint]) => ({ id, text, hint: hint ?? '' }));
	if (key === 'youth-worry')
		return YOUTH_WORRY.map(([id, text, hint]) => ({ id, text, hint: hint ?? '' }));
	if (key === 'youth-hooks') return YOUTH_HOOKS.map(([id, text, fits]) => ({ id, text, fits }));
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

export const formatsOf = (items: SocialItem[]): LibraryFormat[] =>
	live(items).map((i) => {
		const fits = str(i.fits);
		const drawing = str(i.drawing);
		return {
			id: i.id,
			title: str(i.title),
			fits: (FORMAT_FITS as readonly string[]).includes(fits) ? fits : 'other',
			drawing: (DRAWING_KINDS as readonly string[]).includes(drawing)
				? (drawing as DrawingKind)
				: 'photo-grid',
			recipe: str(i.recipe),
			shots: str(i.shots)
				.split(/\r?\n/)
				.map((l) => l.replace(/^\s*(?:[-*]|\d+[.)])\s*/, '').trim())
				.filter(Boolean)
		};
	});

export const audiencesOf = (items: SocialItem[]) =>
	live(items).map((i) => ({
		id: i.id,
		title: str(i.title),
		who: str(i.who),
		need: str(i.need)
	}));

export const voiceOf = (items: SocialItem[]) =>
	live(items).map((i) => ({ id: i.id, text: str(i.text), example: str(i.example) }));

/** The shots of one library format (the post card can show them), empty when it is unknown. */
export function shotListOf(formats: readonly LibraryFormat[], key: string | null | undefined) {
	return formats.find((f) => f.id === key)?.shots ?? [];
}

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
		policy: policyOf(items('policy')),
		formats: formatsOf(items('formats')),
		audiences: audiencesOf(items('audiences')),
		voice: voiceOf(items('voice')),
		youthCheck: checklistOf(items('youth-check')),
		youthHooks: hooksOf(items('youth-hooks')),
		youthWorry: checklistOf(items('youth-worry'))
	};
}

/** The code defaults on their own (fixture mode, tests, a database error). */
export const DEFAULT_SOCIAL_LISTS: SocialLists = readSocialLists({});
