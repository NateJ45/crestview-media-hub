// Field cards (docs/CREATIVE-TOOLS-PLAN.md part 4, DESIGN.md "Field cards"): a recipe card for
// the Photo and Video jobs, for someone who has never held a camera. One `documents` row per job,
// kind `field-card`, slug `photo` or `video`, the whole card in `meta`. Readers get the published
// card over the code default below (never empty); leaders edit it at /admin/content/field-cards
// (`fieldcards.edit`) with ListEditor.
//
// A card has a glance part (settings to copy, every-shot steps, an "if this, do that" fix list)
// that fits one phone screen, and lines under it grouped by section (shot list, habits, room
// rules, before and after). Before and after lines are ticks: their ids are permanent because a
// person's ticks for a claimed shoot key on them (`field_card_ticks`).
//
// Camera words: values may carry tokens ({shutterMode}, {trackingFocus}, {expComp}, {battery})
// filled from the card's camera make (`fillCamera`), so the card reads in the words printed on
// the camera in the bag. The church camera is a Canon EOS R6 Mark II (Nathan, 2026-12-04).
//
// The room rules name places and actions only, never people or who may not appear.
// Pure: no server imports.
import { jobName } from '#lib/catalog.js';
import { SITUATIONS, type SituationKey } from '#lib/shot-list.js';
import {
	assignIds,
	validateItems,
	type ListField,
	type ListItem,
	type ListProblems
} from '#lib/components/content/list-editor.js';

export const FIELD_CARD_KIND = 'field-card';
export const FIELD_CARD_JOBS = ['photo', 'video'] as const;
export type FieldCardJob = (typeof FIELD_CARD_JOBS)[number];
export const isFieldCardJob = (v: unknown): v is FieldCardJob =>
	typeof v === 'string' && (FIELD_CARD_JOBS as readonly string[]).includes(v);

export const FIELD_CARD_TITLES: Record<FieldCardJob, string> = {
	get photo() {
		return `${jobName('photo')} field card`;
	},
	get video() {
		return `${jobName('video')} field card`;
	}
};

/** The pages a card is read on (saved for offline use by the service worker). */
export const fieldCardPath = (job: FieldCardJob) => `/my/shoots/card/${job}`;

// ---------- camera words ----------

export const CAMERA_MAKES = ['canon', 'nikon', 'sony'] as const;
export type CameraMake = (typeof CAMERA_MAKES)[number];
export const isCameraMake = (v: unknown): v is CameraMake =>
	typeof v === 'string' && (CAMERA_MAKES as readonly string[]).includes(v);

export const CAMERA_LABELS: Record<CameraMake, string> = {
	canon: 'Canon EOS R6 Mark II',
	nikon: 'Nikon',
	sony: 'Sony'
};

export const CAMERA_TOKENS = ['shutterMode', 'trackingFocus', 'expComp', 'battery'] as const;
export type CameraToken = (typeof CAMERA_TOKENS)[number];

export const CAMERA_WORDS: Record<CameraMake, Record<CameraToken, string>> = {
	canon: {
		shutterMode: 'Tv',
		trackingFocus: 'Servo AF',
		expComp: 'The big dial on the back',
		battery: 'LP-E6NH'
	},
	nikon: {
		shutterMode: 'S',
		trackingFocus: 'AF-C',
		expComp: 'The +/- button',
		battery: 'the spare'
	},
	sony: {
		shutterMode: 'S',
		trackingFocus: 'AF-C',
		expComp: 'The +/- dial',
		battery: 'the spare'
	}
};

/**
 * Fills the camera tokens; an unknown token is left as it is so an editor can see it. The words
 * are written to start a line, so mid-sentence (after a comma or a word) a leading "The" drops
 * to lower case: "If the flames are a white blob, the big dial ...". Names (Tv, Servo AF) stay.
 */
export function fillCamera(text: string, make: CameraMake): string {
	const words = CAMERA_WORDS[make];
	return text.replace(/\{(\w+)\}/g, (all, k: string, at: number) => {
		if (!(CAMERA_TOKENS as readonly string[]).includes(k)) return all;
		const w = words[k as CameraToken];
		const before = text.slice(0, at).trimEnd();
		return /^The\b/.test(w) && /[,\p{L}]$/u.test(before) ? 't' + w.slice(1) : w;
	});
}

// ---------- the stored shape ----------

export const FIELD_CARD_LIMITS = {
	intro: 200,
	set: 40,
	to: 80,
	step: 160,
	when: 80,
	fix: 160,
	line: 240,
	items: 40,
	/** One situation's settings (a line each, "Setting: value") and tips (a line each). */
	situationSettings: 600,
	situationTips: 900,
	situationLine: 160
};

/** "Set it once": a setting and what to set it to (`to` is drawn large). */
export type SettingItem = ListItem & { set?: string; to?: string; note?: string };
/** "Every shot": one short instruction. */
export type StepItem = ListItem & { text?: string };
/** "Fix it": if the picture is ..., do this. */
export type FixItem = ListItem & { when?: string; fix?: string };

export const LINE_SECTIONS = ['shots', 'habits', 'rules', 'before', 'after'] as const;
export type LineSection = (typeof LINE_SECTIONS)[number];
/** A line under the glance part, in one of the fixed sections. */
export type LineItem = ListItem & { section?: string; text?: string };

/** Before and after are ticks; the others are read. */
export const TICK_SECTIONS: readonly LineSection[] = ['before', 'after'];

export const SECTION_TITLES: Record<FieldCardJob, Record<LineSection, string>> = {
	photo: {
		shots: 'The Sunday shot list',
		habits: 'Three habits for better pictures',
		rules: 'Room rules',
		before: 'Before you start',
		after: 'After, the same day'
	},
	video: {
		shots: 'The Sunday shot list',
		habits: 'Holding and moving the camera',
		rules: 'Room rules',
		before: 'Before you start',
		after: 'After, the same day'
	}
};

/**
 * Technique for one tricky situation (docs/SHOOT-DAY-PLAN.md part 5). `id` is the situation key
 * (`SITUATIONS`, also the page anchor): one item per key, never added or removed. `settings` is one
 * "Setting: value" per line (copied to the camera), `tips` one plain tip per line. A card is for
 * one job, so Photo and Video each carry their own wording.
 */
export type SituationItem = ListItem & { id: SituationKey; settings?: string; tips?: string };

export interface FieldCard {
	job: FieldCardJob;
	camera: CameraMake;
	/** True once a leader has tried the numbers in the room ("Being checked" goes). */
	checked: boolean;
	intro: string;
	settings: SettingItem[];
	steps: StepItem[];
	fixes: FixItem[];
	lines: LineItem[];
	/** One per `SITUATIONS` key, in that order. */
	situations: SituationItem[];
}

export const SITUATION_FIELDS: ListField[] = [
	{
		key: 'settings',
		label: 'Settings to copy',
		hint: 'One a line, "Setting: value". Camera words: {shutterMode}, {trackingFocus}, {expComp}, {battery}.',
		type: 'textarea',
		required: true,
		max: FIELD_CARD_LIMITS.situationSettings
	},
	{
		key: 'tips',
		label: 'Tips',
		hint: 'One plain instruction a line. **Bold** the words people must not miss.',
		type: 'textarea',
		required: true,
		max: FIELD_CARD_LIMITS.situationTips
	}
];

export const SETTING_FIELDS: ListField[] = [
	{ key: 'set', label: 'Setting', type: 'text', required: true, max: FIELD_CARD_LIMITS.set },
	{
		key: 'to',
		label: 'Set it to',
		hint: 'Drawn large. Camera words: {shutterMode}, {trackingFocus}, {expComp}, {battery}.',
		type: 'text',
		required: true,
		max: FIELD_CARD_LIMITS.to
	},
	{
		key: 'note',
		label: 'Small note under it',
		hint: 'Optional, a few words.',
		type: 'text',
		max: FIELD_CARD_LIMITS.to
	}
];

export const STEP_FIELDS: ListField[] = [
	{
		key: 'text',
		label: 'Step',
		hint: 'One instruction. **Bold** the words people must not miss.',
		type: 'text',
		required: true,
		max: FIELD_CARD_LIMITS.step
	}
];

export const FIX_FIELDS: ListField[] = [
	{
		key: 'when',
		label: 'If it is...',
		hint: 'What they see, in their words: "Blurry, and they were moving".',
		type: 'text',
		required: true,
		max: FIELD_CARD_LIMITS.when
	},
	{
		key: 'fix',
		label: 'Do this',
		type: 'text',
		required: true,
		max: FIELD_CARD_LIMITS.fix
	}
];

export const LINE_FIELDS: ListField[] = [
	{
		key: 'section',
		label: 'Section',
		type: 'select',
		required: true,
		options: LINE_SECTIONS.map((s) => ({ value: s, label: SECTION_TITLES.photo[s] }))
	},
	{
		key: 'text',
		label: 'Line',
		hint: 'Places and actions only, never people. Before and after lines are ticks.',
		type: 'textarea',
		required: true,
		max: FIELD_CARD_LIMITS.line
	}
];

// ---------- the built-in cards (docs/FIELD-CARDS.md) ----------

const set = (id: string, s: string, to: string, note = ''): SettingItem => ({
	id,
	set: s,
	to,
	note
});
const step = (id: string, text: string): StepItem => ({ id, text });
const fix = (id: string, when: string, f: string): FixItem => ({ id, when, fix: f });
const line = (id: string, section: LineSection, text: string): LineItem => ({ id, section, text });

const sit = (key: SituationKey, settings: string[], tips: string[]): SituationItem => ({
	id: key,
	settings: settings.join('\n'),
	tips: tips.join('\n')
});

const PHOTO_SITUATIONS: SituationItem[] = [
	sit(
		'low-light',
		['Shutter: 1/125', 'ISO: Auto, up to 12800', 'Aperture: Lowest f-number', 'Flash: Off'],
		[
			'**Grainy beats blurry.** Let the ISO go high.',
			'Brace your elbows against your body, or lean on a pillar, and breathe out as you press.',
			'Wait for people to be still for a moment, then take three.',
			'Still too dark: {expComp} to **+1**, then shutter to **1/80** for people who are not moving.'
		]
	),
	sit(
		'candlelight',
		[
			'Shutter: 1/125',
			'ISO: 6400 to 12800',
			'Aperture: Lowest f-number',
			'White balance: Tungsten',
			'Flash: Off'
		],
		[
			'**Expose for the faces.** Let the rest of the room go dark; it is meant to.',
			'If the flames are a white blob, {expComp} down one step.',
			'**No flash**, and no torch or phone light.',
			'Hands holding a candle and the glow on a face are the pictures. Move slowly, and use silent shutter.'
		]
	),
	sit(
		'candids',
		[
			'Shutter: 1/500',
			'Focus: {trackingFocus}, eye detection on',
			'Drive: Continuous',
			'ISO: Auto'
		],
		[
			"**Get down** to a child's eye level. Pictures from above look like a security camera.",
			'Hands, a laugh and a hug beat a posed smile. Keep shooting through the moment.',
			'Take a wide one first so the picture says where it is, then go in close.',
			'Be the person nobody notices. If someone waves you off, stop.'
		]
	),
	sit(
		'food',
		['Shutter: 1/125', 'ISO: Auto', 'White balance: Auto', 'Flash: Off'],
		[
			'Take the tables **before** anyone sits, with the napkins straight and the cups full.',
			'Shoot the serving line from the end, with the food and the faces in one picture.',
			'Stand a little above the plate, not directly over it.',
			'Check for tray corners or bins at the edge of the frame before you press.'
		]
	),
	sit(
		'stage',
		[
			'Shutter: 1/250',
			'ISO: Auto',
			'Metering: Spot, on a face',
			'Exposure comp: -1 to start',
			'White balance: Tungsten'
		],
		[
			'Stage lights fool the camera. Faces too bright: {expComp} down. Faces too dark: up.',
			'Wait for a **lit face** and an open mouth or raised hands, then take three.',
			'Coloured lights change the skin. Do not chase it; pick the pictures that look natural.',
			'Stay in your shot spot. Never step on or in front of the platform.'
		]
	),
	sit(
		'outdoor',
		[
			'Shutter: 1/500',
			'ISO: 100 to 400',
			'Aperture: f/5.6 to f/8',
			'White balance: Daylight (cloudy day: Cloudy)'
		],
		[
			'**Sun behind you,** or put people in open shade. Never squinting into the sun.',
			'Sun behind the person: {expComp} to **+1** so their face is not a silhouette.',
			'Hats cast a shadow over eyes. Shoot from slightly lower, or ask for the brim up.',
			'Check the card and the battery before you go out: it is hard to run back.'
		]
	)
];

const VIDEO_SITUATIONS: SituationItem[] = [
	sit(
		'low-light',
		[
			'Shutter: 1/60 (never faster)',
			'Aperture: Lowest f-number',
			'ISO: Up to 12800',
			'White balance: Tungsten, not Auto'
		],
		[
			'**Lock the white balance and exposure** before you press record, so it does not drift mid-clip.',
			'Use a tripod or brace on a pillar. Dark rooms make every wobble show.',
			'Hold each clip for **ten seconds**, even when nothing seems to happen.',
			'Guard the audio: get close to what matters, and keep your hand off the lens and mic.'
		]
	),
	sit(
		'candlelight',
		[
			'Shutter: 1/60',
			'ISO: 6400 to 12800',
			'White balance: Tungsten, locked',
			'Focus: {trackingFocus}, face detection on'
		],
		[
			'**Expose for the faces.** Flames can be bright; the dark room is part of the picture.',
			'Slow wide shots of the whole room, then a close shot of hands and flames.',
			'No camera light. **No flash, no torch.**',
			'Stay still when the room is quiet: it is easy to hear a shuffle. Hold ten seconds.'
		]
	),
	sit(
		'candids',
		[
			'Frame rate: 30p',
			'Shutter: 1/60',
			'Focus: {trackingFocus}, face detection on',
			'White balance: Locked'
		],
		[
			'Hold the camera still and let **people** move through the frame.',
			'Press record 3 seconds early. The moment you wanted is usually just before you start.',
			'Get each moment wide, middle and close, ten seconds each.',
			'Children at eye level. Tap the face to refocus if it hunts.'
		]
	),
	sit(
		'food',
		['Frame rate: 30p', 'Shutter: 1/60', 'White balance: Locked', 'ISO: Auto'],
		[
			'Slow, steady shots: the serving line, hands passing plates, people laughing at a table.',
			'Start on the food and move to the faces, or the other way round, never both in one clip.',
			'Hold ten seconds. The editor will need it.',
			'Room chatter is the sound you want. Stay close and do not talk over it.'
		]
	),
	sit(
		'stage',
		[
			'Frame rate: 30p',
			'Shutter: 1/60',
			'Exposure: Locked on a face',
			'White balance: Tungsten, locked'
		],
		[
			'Stage lights change. **Lock exposure on a face** so the picture does not pump.',
			'**Do not zoom** while you record. Stop, zoom, start again.',
			'Stay in your shot spot, and keep the whole body in view for the wide.',
			'Hold each clip ten seconds, and leave a few seconds at the start and the end.'
		]
	),
	sit(
		'outdoor',
		[
			'Frame rate: 30p',
			'Shutter: 1/60',
			'ISO: 100',
			'Aperture: f/8 (to stop it going white)',
			'White balance: Daylight'
		],
		[
			'Too bright even at ISO 100? Close the aperture, or move into shade.',
			'**Wind ruins audio.** Turn your back to it, or use the mic with its cover on.',
			'Sun behind you, and keep your own shadow out of the shot.',
			'Hold each clip ten seconds, and check the card has room.'
		]
	)
];

const PHOTO: FieldCard = {
	job: 'photo',
	camera: 'canon',
	checked: false,
	intro: 'Copy the settings, take three of everything, and fix what looks wrong with the list.',
	settings: [
		set('p-mode', 'Mode dial', '{shutterMode}', 'Shutter priority'),
		set('p-shutter', 'Shutter', '1/250', 'People moving: 1/500'),
		set('p-iso', 'ISO', 'Auto'),
		set('p-focus', 'Focus', '{trackingFocus}', 'Eye detection on'),
		set('p-drive', 'Drive', 'Continuous', 'Hold down for several'),
		set('p-flash', 'Flash', 'Off', 'Always')
	],
	steps: [
		step('p-step-eyes', 'Check the focus box is on the **eyes**. If not, move it there.'),
		step('p-step-press', 'Half-press to focus, then press all the way.'),
		step('p-step-three', 'Take **3 in a row**. One will be sharp.')
	],
	fixes: [
		fix('p-fix-moving', 'Blurry, and they were moving', 'Shutter to **1/500**'),
		fix('p-fix-still', 'Blurry, and they were still', 'Brace your elbows, breathe out, shoot'),
		fix('p-fix-face', 'Sharp background, soft face', 'Move the focus box onto the eyes'),
		fix('p-fix-dark', 'Too dark', '{expComp} to **+1**. Still dark: shutter to **1/125**'),
		fix('p-fix-bright', 'Faces too bright under stage lights', '{expComp} to **-1**'),
		fix('p-fix-grain', 'Grainy', 'Leave it. Grainy beats blurry'),
		fix('p-fix-orange', 'Orange or yellow', 'White balance to **Tungsten** (the bulb)'),
		fix('p-fix-stripes', 'Stripes across it', 'Turn **silent shutter off**'),
		fix(
			'p-fix-button',
			"The button won't take a picture",
			'Lens switch on **AF**? Card in? Battery?'
		)
	],
	lines: [
		line('p-shot-wide', 'shots', '**One wide** of the whole room from the back, during a song.'),
		line(
			'p-shot-preacher',
			'shots',
			'**The preacher**: three different expressions, from the side aisle.'
		),
		line('p-shot-band', 'shots', '**The band**: one wide of all of them, one close of each.'),
		line(
			'p-shot-singing',
			'shots',
			'**People singing**: from the side, faces in profile or backs of heads.'
		),
		line(
			'p-shot-details',
			'shots',
			'**Hands and details**: hands on a Bible, the table, candles, coffee after.'
		),
		line(
			'p-shot-around',
			'shots',
			'**Before and after**: people arriving, greeting, talking in the hall.'
		),
		line(
			'p-habit-closer',
			'habits',
			'**Get closer.** If it looks small on the screen, take two steps in.'
		),
		line('p-habit-thirds', 'habits', '**Eyes on the top third** of the frame, not the middle.'),
		line(
			'p-habit-moment',
			'habits',
			'**Wait for the moment**: a laugh, raised hands, a hug. Keep shooting through it.'
		),
		line('p-rule-flash', 'rules', '**No flash in worship.** Ever.'),
		line(
			'p-rule-prayer',
			'rules',
			'**Prayer:** stand still, no clicks. Use silent shutter or do not shoot.'
		),
		line(
			'p-rule-spots',
			'rules',
			'**Communion and baptisms:** shoot only from the spots the brief gives you.'
		),
		line(
			'p-rule-aisle',
			'rules',
			'**Stay off the centre aisle** during the service, and never stand between the people and the front.'
		),
		line('p-rule-clear', 'rules', '**Keep-clear areas** in the brief mean no pictures there.'),
		line(
			'p-rule-wave',
			'rules',
			'If someone waves you off, **stop**, and tell a leader afterwards.'
		),
		line(
			'p-rule-phone',
			'rules',
			'**Nothing goes on your own phone or social media.** Every picture goes into the hub.'
		),
		line('p-before-battery', 'before', 'Battery charged ({battery}), spare in your pocket'),
		line('p-before-card', 'before', 'Card in, with room on it'),
		line('p-before-settings', 'before', 'Settings above checked'),
		line('p-before-brief', 'before', 'Read the shoot brief'),
		line('p-before-test', 'before', 'Arrive 15 minutes early and take a test picture'),
		line('p-after-pick', 'after', 'Pick your best (30 good beats 400 mixed)'),
		line('p-after-upload', 'after', 'Upload them with "Add many at once"'),
		line('p-after-mark', 'after', 'Mark your shoot "Uploaded"'),
		line('p-after-charge', 'after', 'Battery on charge, camera back where it lives')
	],
	situations: PHOTO_SITUATIONS
};

const VIDEO: FieldCard = {
	job: 'video',
	camera: 'canon',
	checked: false,
	intro:
		'Copy the settings, hold every shot for ten seconds, and fix what looks wrong with the list.',
	settings: [
		set('v-switch', 'Switch', 'Movie', 'Then dial to {shutterMode}'),
		set('v-fps', 'Frame rate', '30p', 'Shows as 29.97P'),
		set('v-shutter', 'Shutter', '1/60', 'Double the frame rate'),
		set('v-iso', 'ISO', 'Auto'),
		set('v-wb', 'White balance', 'Tungsten', 'Outdoors: Daylight. Never Auto'),
		set('v-focus', 'Focus', 'Face tracking', 'Eye detection on')
	],
	steps: [
		step('v-step-early', 'Press record **3 seconds before** the moment.'),
		step('v-step-hold', 'Hold still and count **10 seconds**.'),
		step('v-step-zoom', "**Don't zoom** while recording. Stop, zoom, start again."),
		step('v-step-three', 'Get each moment three ways: **wide, middle, close**.')
	],
	fixes: [
		fix('v-fix-flicker', 'Flickering or striped', 'Shutter to **1/60** (or **1/120**)'),
		fix('v-fix-shaky', 'Shaky', 'Elbows in, lean on a pillar, zoom out wider'),
		fix('v-fix-dark', 'Too dark', 'Lens to its **lowest f-number**, then let ISO rise'),
		fix('v-fix-colour', 'Changing colour mid-clip', 'White balance off Auto'),
		fix('v-fix-focus', 'Focus pumping in and out', 'Tap the face to focus, or step back a little'),
		fix('v-fix-sound', 'Sound is just room noise', "Get within arm's length, or use the mic"),
		fix(
			'v-fix-stopped',
			'Recording stopped by itself',
			'Card full, battery, or too hot: swap and carry on'
		)
	],
	lines: [
		line('v-shot-wide', 'shots', '**Wide of the room** during a song: 20 seconds, no moving.'),
		line('v-shot-band', 'shots', '**The band** from the side: wide, then each player close.'),
		line('v-shot-singing', 'shots', '**People singing**: slow and steady, from the side aisle.'),
		line('v-shot-details', 'shots', '**Details**: hands, candles, the table, coffee after.'),
		line(
			'v-shot-around',
			'shots',
			'**Before and after**: arriving, greeting, laughing in the hall.'
		),
		line(
			'v-shot-sermon',
			'shots',
			'The sermon is already recorded by the livestream: only film it if the brief asks.'
		),
		line(
			'v-habit-way',
			'habits',
			'**Sideways** for YouTube and the screens, **upright** for Reels and Stories. Not sure? Sideways.'
		),
		line('v-habit-still', 'habits', '**Not moving is always fine.**'),
		line(
			'v-habit-slow',
			'habits',
			'If you move, move **slowly**, and only one way: pan or walk, not both.'
		),
		line('v-habit-ends', 'habits', 'Start and end every move on **something worth seeing**.'),
		line('v-rule-light', 'rules', '**No camera light** in worship.'),
		line(
			'v-rule-prayer',
			'rules',
			"**Prayer:** don't move and don't record unless the brief asks."
		),
		line(
			'v-rule-spots',
			'rules',
			'**Communion and baptisms:** film only from the spots the brief gives you.'
		),
		line(
			'v-rule-aisle',
			'rules',
			'**Stay off the centre aisle** during the service, and never stand between the people and the front.'
		),
		line('v-rule-clear', 'rules', '**Keep-clear areas** in the brief mean no filming there.'),
		line(
			'v-rule-wave',
			'rules',
			'If someone waves you off, **stop**, and tell a leader afterwards.'
		),
		line(
			'v-rule-phone',
			'rules',
			'**Nothing goes on your own phone or social media.** Every clip goes into the hub.'
		),
		line('v-before-battery', 'before', 'Battery charged ({battery}), spare in your pocket'),
		line('v-before-card', 'before', 'Card in, with at least an hour of room (both slots)'),
		line(
			'v-before-settings',
			'before',
			'Settings above checked, frame rate and shutter especially'
		),
		line('v-before-brief', 'before', 'Read the shoot brief: sideways or upright?'),
		line('v-before-test', 'before', 'Record a 10-second test and play it back with sound'),
		line('v-after-keep', 'after', 'Keep the good clips, skip the rest'),
		line(
			'v-after-upload',
			'after',
			'Upload them with "Add many at once" (MP4, 20 MB each; longer clips go to a leader)'
		),
		line('v-after-mark', 'after', 'Mark your shoot "Uploaded"'),
		line('v-after-charge', 'after', 'Battery on charge, camera back where it lives')
	],
	situations: VIDEO_SITUATIONS
};

const DEFAULTS: Record<FieldCardJob, FieldCard> = { photo: PHOTO, video: VIDEO };

/** A fresh copy of the built-in card for a job. */
export function defaultFieldCard(job: FieldCardJob): FieldCard {
	return structuredClone(DEFAULTS[job]);
}

// ---------- reading and checking ----------

const str = (v: unknown, max: number) =>
	typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
const live = <T extends ListItem>(items: T[]) => items.filter((i) => !i.archived);

function uniqueIds<T extends ListItem>(items: T[], prefix: string): T[] {
	const seen = new Set<string>();
	return assignIds(items).map((it) => {
		if (!seen.has(it.id)) return (seen.add(it.id), it);
		const id = `${prefix}-${seen.size + 1}-${Math.random().toString(36).slice(2, 8)}`;
		seen.add(id);
		return { ...it, id };
	}) as T[];
}

function cleanList<T extends ListItem>(
	raw: unknown,
	keys: { key: string; max: number }[],
	prefix: string
): T[] {
	if (!Array.isArray(raw)) return [];
	const rows = raw
		.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object')
		.slice(0, FIELD_CARD_LIMITS.items)
		.map((r) => {
			const it: ListItem = { id: str(r.id, 80) };
			for (const k of keys) it[k.key] = str(r[k.key], k.max);
			if (r.archived === true) it.archived = true;
			return it as T;
		});
	return uniqueIds(rows, prefix);
}

/** A line-per-row text: lines trimmed, blanks dropped, each line and the whole capped. */
function multiline(v: unknown, max: number): string {
	if (typeof v !== 'string') return '';
	return v
		.split(/\r?\n/)
		.map((l) => l.replace(/\s+/g, ' ').trim().slice(0, FIELD_CARD_LIMITS.situationLine))
		.filter(Boolean)
		.join('\n')
		.slice(0, max);
}

/**
 * One item per situation key, in order. A card saved before situations existed (or missing a key)
 * gets the built-in words for it, so a reader never meets a gap.
 */
function cleanSituationCards(job: FieldCardJob, raw: unknown): SituationItem[] {
	const rows = Array.isArray(raw)
		? raw.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object')
		: [];
	return SITUATIONS.map(({ key }) => {
		const row = rows.find((r) => r.id === key);
		const base = DEFAULTS[job].situations.find((s) => s.id === key)!;
		if (!row) return { ...base };
		return {
			id: key,
			settings: multiline(row.settings, FIELD_CARD_LIMITS.situationSettings),
			tips: multiline(row.tips, FIELD_CARD_LIMITS.situationTips)
		};
	});
}

/** Keeps only the known keys, trims text, gives every item a permanent id. */
export function cleanFieldCard(job: FieldCardJob, raw: unknown): FieldCard {
	const m = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	const L = FIELD_CARD_LIMITS;
	return {
		job,
		camera: isCameraMake(m.camera) ? m.camera : 'canon',
		checked: m.checked === true,
		intro: str(m.intro, L.intro),
		settings: cleanList<SettingItem>(
			m.settings,
			[
				{ key: 'set', max: L.set },
				{ key: 'to', max: L.to },
				{ key: 'note', max: L.to }
			],
			'set'
		),
		steps: cleanList<StepItem>(m.steps, [{ key: 'text', max: L.step }], 'step'),
		fixes: cleanList<FixItem>(
			m.fixes,
			[
				{ key: 'when', max: L.when },
				{ key: 'fix', max: L.fix }
			],
			'fix'
		),
		lines: cleanList<LineItem>(
			m.lines,
			[
				{ key: 'section', max: 20 },
				{ key: 'text', max: L.line }
			],
			'line'
		).map((l) =>
			LINE_SECTIONS.includes(l.section as LineSection) ? l : { ...l, section: 'rules' }
		),
		situations: cleanSituationCards(job, m.situations)
	};
}

export type FieldCardProblems = {
	settings?: ListProblems;
	steps?: ListProblems;
	fixes?: ListProblems;
	lines?: ListProblems;
	situations?: ListProblems;
	intro?: string;
};

export type FieldCardCheck =
	{ ok: true; card: FieldCard } | { ok: false; problems: FieldCardProblems; message: string };

/** The server's check before a save: every list keeps at least one live item, fields filled. */
export function validateFieldCard(job: FieldCardJob, raw: unknown): FieldCardCheck {
	const card = cleanFieldCard(job, raw);
	const problems: FieldCardProblems = {};
	if (!card.intro) problems.intro = 'Say in one line what the card is for.';
	const lists = [
		['settings', card.settings, SETTING_FIELDS],
		['steps', card.steps, STEP_FIELDS],
		['fixes', card.fixes, FIX_FIELDS],
		['lines', card.lines, LINE_FIELDS]
	] as const;
	for (const [key, items, fields] of lists) {
		const p = validateItems(items, fields);
		if (Object.keys(p).length) problems[key] = p;
	}
	const sp = validateItems(card.situations, SITUATION_FIELDS);
	if (Object.keys(sp).length) problems.situations = sp;
	const empty = lists.filter(([, items]) => !live(items as ListItem[]).length);
	if (empty.length)
		return {
			ok: false,
			problems,
			message: 'Keep at least one item in every list. Archive the rest instead of all of them.'
		};
	return Object.keys(problems).length
		? {
				ok: false,
				problems,
				message: 'Some of these need another look. The problems are beside the fields.'
			}
		: { ok: true, card };
}

/** A stored card, or null when missing or not valid (the reader then uses the default). */
export function readFieldCard(job: FieldCardJob, meta: unknown): FieldCard | null {
	if (!meta || typeof meta !== 'object') return null;
	const check = validateFieldCard(job, meta);
	return check.ok ? check.card : null;
}

// ---------- what a reader gets ----------

export interface CardLine {
	id: string;
	text: string;
}

export interface CardSection {
	key: LineSection;
	title: string;
	ticks: boolean;
	lines: CardLine[];
}

export interface ReadyCard {
	job: FieldCardJob;
	camera: CameraMake;
	cameraLabel: string;
	checked: boolean;
	intro: string;
	settings: { id: string; set: string; to: string; note: string }[];
	steps: CardLine[];
	fixes: { id: string; when: string; fix: string }[];
	sections: CardSection[];
	situations: ReadySituation[];
}

export interface ReadySituation {
	key: SituationKey;
	label: string;
	hint: string;
	/** "Setting: value" lines split at the first colon (`set` is empty for a line with none). */
	settings: { set: string; to: string }[];
	tips: string[];
}

const splitLines = (t: string | undefined) =>
	(t ?? '')
		.split('\n')
		.map((l) => l.trim())
		.filter(Boolean);

/** Live items only, camera words filled, sections in their fixed order (empty ones left out). */
export function readyCard(card: FieldCard): ReadyCard {
	const f = (t: string | undefined) => fillCamera(t ?? '', card.camera);
	const sections = LINE_SECTIONS.map((key) => ({
		key,
		title: SECTION_TITLES[card.job][key],
		ticks: TICK_SECTIONS.includes(key),
		lines: live(card.lines)
			.filter((l) => l.section === key)
			.map((l) => ({ id: l.id, text: f(l.text) }))
	})).filter((s) => s.lines.length);
	return {
		job: card.job,
		camera: card.camera,
		cameraLabel: CAMERA_LABELS[card.camera],
		checked: card.checked,
		intro: f(card.intro),
		settings: live(card.settings).map((s) => ({
			id: s.id,
			set: f(s.set),
			to: f(s.to),
			note: f(s.note)
		})),
		steps: live(card.steps).map((s) => ({ id: s.id, text: f(s.text) })),
		fixes: live(card.fixes).map((x) => ({ id: x.id, when: f(x.when), fix: f(x.fix) })),
		sections,
		situations: SITUATIONS.map(({ key, label, hint }) => {
			const it = card.situations.find((s) => s.id === key);
			return {
				key,
				label,
				hint,
				settings: splitLines(it?.settings).map((l) => {
					const at = l.indexOf(':');
					const raw = at < 0 ? { set: '', to: l } : { set: l.slice(0, at), to: l.slice(at + 1) };
					return { set: f(raw.set.trim()), to: f(raw.to.trim()) };
				}),
				tips: splitLines(it?.tips).map(f)
			};
		})
	};
}

/** The card's settings for one shoot's tricky parts, in the card's order ("Candlelight"). */
export const trickyOf = (card: ReadyCard | undefined, keys: readonly SituationKey[]) =>
	(card?.situations ?? []).filter((s) => keys.includes(s.key) && s.settings.length);

/** The ids a person may tick on this card (before and after lines). */
export function tickIds(card: FieldCard): Set<string> {
	return new Set(
		live(card.lines)
			.filter((l) => TICK_SECTIONS.includes(l.section as LineSection))
			.map((l) => l.id)
	);
}
