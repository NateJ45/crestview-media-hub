import { describe, expect, it } from 'vitest';
import { inlinePlain, parseInline, safeHref } from './inline';
import { isMediaRef, mediaRef, resolvePhoto } from './photos';
import { BLOCKS, BLOCK_TYPES } from './registry';
import { HUB_SCREENS } from './types';
import { fillPageTokens, fillTokens } from './tokens';
import { validatePageMeta } from './validate';
import { CREDIT_MAX, QUOTE_MAX, VOICES_MAX, stepVoice, voiceItems } from './voices';
import { photos } from '#lib/content/photos.js';

const page = (blocks: unknown[]) => ({
	seo: { title: 'Test', description: '', image: null },
	blocks
});
const text = { id: 'a', type: 'text', variant: 'tint', text: 'Hello' };

describe('validatePageMeta', () => {
	it('accepts a small good page', () => {
		expect(validatePageMeta(page([text])).ok).toBe(true);
	});

	it('rejects things that are not a page', () => {
		expect(validatePageMeta(null).ok).toBe(false);
		expect(validatePageMeta({ blocks: [] }).ok).toBe(false);
		expect(validatePageMeta({ ...page([]), extra: 1 }).ok).toBe(false);
	});

	it('rejects unknown block types, repeated ids and unknown fields', () => {
		const bad = (blocks: unknown[]) => {
			const r = validatePageMeta(page(blocks));
			return r.ok ? [] : r.problems;
		};
		expect(bad([{ id: 'a', type: 'marquee' }])[0]).toContain('not a block type');
		expect(bad([text, { ...text }])[0]).toContain('used twice');
		expect(bad([{ ...text, colour: 'red' }])[0]).toContain('unknown field "colour"');
		expect(bad([{ ...text, id: '' }])[0]).toContain('id: missing');
		expect(bad([{ ...text, hidden: 'yes' }])[0]).toContain('hidden');
	});

	it('is strict about each kind of field', () => {
		const bad = (over: Record<string, unknown>) =>
			validatePageMeta(page([{ ...text, ...over }])).ok === false;
		expect(bad({ text: 3 })).toBe(true);
		expect(bad({ variant: 'loud' })).toBe(true);
		expect(bad({ span: 's-2' })).toBe(true);
		expect(bad({ span: 's-5 m-12' })).toBe(false);

		const cta = {
			id: 'c',
			type: 'cta',
			title: 'T',
			lede: 'L',
			facts: [{ title: 'A', text: 'B' }],
			button: { label: 'Go', href: '/try' },
			emphasis: 'primary',
			ask: '',
			spacing: 'normal'
		};
		const ctaOk = (over: Record<string, unknown>) =>
			validatePageMeta(page([{ ...cta, ...over }])).ok;
		expect(ctaOk({})).toBe(true);
		expect(ctaOk({ button: null })).toBe(false);
		expect(ctaOk({ button: { label: 'Go' } })).toBe(false);
		expect(ctaOk({ facts: [{ title: 'A' }] })).toBe(false);
		expect(ctaOk({ facts: [{ title: 'A', text: 'B', extra: 'C' }] })).toBe(false);
		// The marquee is optional: a stored copy without it passes, a string passes, a number does not.
		expect(ctaOk({ marquee: 'Nobody starts knowing how' })).toBe(true);
		expect(ctaOk({ marquee: '' })).toBe(true);
		expect(ctaOk({ marquee: 4 })).toBe(false);
	});

	it('only takes safe links: /..., #..., https://, http:// or mailto:', () => {
		const cta = (href: string) => ({
			id: 'c',
			type: 'cta',
			title: 'T',
			lede: 'L',
			facts: [],
			button: { label: 'Go', href },
			emphasis: 'primary',
			ask: '',
			spacing: 'normal'
		});
		const ok = (href: string) => validatePageMeta(page([cta(href)])).ok;
		for (const good of [
			'/try',
			'#step-2',
			'https://subsplash.com/x',
			'http://x.org',
			'mailto:a@b.c'
		])
			expect(ok(good), good).toBe(true);
		for (const bad of ['javascript:alert(1)', '//evil.example', 'data:text/html,x', 'try', ''])
			expect(ok(bad), bad).toBe(false);
		// A browser reads a backslash as a slash and drops tabs and line breaks, so each of these
		// would leave the site.
		for (const bad of [
			'/\\evil.example',
			'/\t/evil.example',
			'/\n/evil.example',
			'/\r/evil.example',
			'https://x.org/\tpath',
			'mailto:a@b.c\n'
		]) {
			expect(safeHref(bad), JSON.stringify(bad)).toBe(false);
			expect(ok(bad), JSON.stringify(bad)).toBe(false);
		}

		const inline = (s: string) => validatePageMeta(page([{ ...text, text: s }])).ok;
		expect(inline('See [the guide](/learn).')).toBe(true);
		expect(inline('See [the guide](javascript:alert(1)).')).toBe(false);
		expect(inline('See [the guide](//evil.example).')).toBe(false);

		const story = (href: string) => ({
			id: 's',
			type: 'photo',
			variant: 'story',
			photo: null,
			title: 'T',
			text: 'W',
			rows: [{ title: 'R', meta: '', href }]
		});
		expect(validatePageMeta(page([story('/sunday')])).ok).toBe(true);
		expect(validatePageMeta(page([story('javascript:x')])).ok).toBe(false);
	});

	it('only takes photos as media:<id> or empty', () => {
		const story = {
			id: 's',
			type: 'photo',
			variant: 'story',
			photo: 'media:6-visitor-welcome',
			title: 'T',
			text: 'W',
			rows: []
		};
		expect(validatePageMeta(page([story])).ok).toBe(true);
		expect(validatePageMeta(page([{ ...story, photo: null }])).ok).toBe(true);
		expect(validatePageMeta(page([{ ...story, photo: '/photos/x.jpg' }])).ok).toBe(false);
	});

	it('only takes known crews as timeline tags', () => {
		const steps = (tags: string[]) => ({
			id: 'w',
			type: 'steps',
			variant: 'timeline',
			items: [{ title: 'T', text: 'W', meta: '', icon: '', tags, photo: null, link: null }],
			asideTitle: '',
			asideText: '',
			endText: '',
			note: '',
			ask: ''
		});
		expect(validatePageMeta(page([steps(['pp', 'team'])])).ok).toBe(true);
		expect(validatePageMeta(page([steps(['drums'])])).ok).toBe(false);
	});
});

describe('public redesign variants', () => {
	const link = { label: 'Go', href: '/try' };
	const hero = {
		id: 'h',
		type: 'hero',
		variant: 'film',
		title: 'T',
		lede: 'L',
		photo: null,
		buttons: [link],
		badges: [],
		sunday: 'hide',
		video: null,
		videoTall: null
	};
	const roles = {
		id: 'r',
		type: 'openRoles',
		title: 'T',
		figure: '',
		link: null,
		coveredText: 'C',
		neededText: 'N {job}',
		button: link
	};
	const form = {
		id: 'f',
		type: 'tryForm',
		variant: 'closing',
		title: 'T',
		lede: 'L',
		items: [{ title: 'A', text: 'B' }],
		photo: null,
		formTitle: 'F'
	};
	const ok = (b: unknown) => validatePageMeta(page([b])).ok;

	it('accepts the film hero and rejects a bad hero style', () => {
		expect(ok(hero)).toBe(true);
		expect(ok({ ...hero, variant: 'movie' })).toBe(false);
	});

	it('accepts openRoles card and line, with or without a style', () => {
		expect(ok(roles)).toBe(true);
		expect(ok({ ...roles, variant: 'card' })).toBe(true);
		expect(ok({ ...roles, variant: 'line' })).toBe(true);
		expect(ok({ ...roles, variant: 'strip' })).toBe(false);
	});

	it('accepts the closing try form and rejects a bad style', () => {
		expect(ok(form)).toBe(true);
		expect(ok({ ...form, variant: 'footer' })).toBe(false);
	});
});

describe('public redesign, second schema stage', () => {
	const ok = (b: unknown) => validatePageMeta(page([b])).ok;
	const job = {
		key: 'sound',
		name: 'Sound',
		text: 'T',
		time: '1h',
		when: 'W',
		need: 'N',
		cta: 'Try it',
		photo: null
	};
	const jobCards = {
		id: 'j',
		type: 'jobCards',
		variant: 'cards',
		title: 'T',
		lede: 'L',
		link: null,
		timeNote: '',
		jobs: [job]
	};
	const step = { title: 'T', text: 'W', meta: '', icon: '', tags: [], photo: null, link: null };
	const steps = {
		id: 's',
		type: 'steps',
		variant: 'timeline',
		items: [step],
		asideTitle: '',
		asideText: '',
		endText: '',
		note: '',
		ask: ''
	};
	const moments = {
		id: 'm',
		type: 'moments',
		title: 'T',
		items: [{ media: 'media:moment-01', caption: '' }]
	};

	it('accepts old-shape jobCards, steps and moments without the new fields', () => {
		expect(ok(jobCards)).toBe(true);
		expect(ok({ ...jobCards, variant: 'tabs' })).toBe(true);
		expect(ok(steps)).toBe(true);
		expect(ok(moments)).toBe(true);
	});

	it('accepts the story jobCards with why, learn and a clip, and rejects bad ones', () => {
		const story = {
			...jobCards,
			variant: 'story',
			jobs: [
				{ ...job, why: 'It is a quiet way to serve.', learn: 'Mixing.', clip: 'media:sound-clip' }
			]
		};
		expect(ok(story)).toBe(true);
		expect(ok({ ...story, jobs: [job] })).toBe(true);
		expect(ok({ ...story, jobs: [{ ...job, clip: 'sound.mp4' }] })).toBe(false);
		expect(ok({ ...story, jobs: [{ ...job, why: 4 }] })).toBe(false);
		expect(ok({ ...jobCards, variant: 'poster' })).toBe(false);
	});

	it('accepts the day steps with a time and a picture, and rejects bad ones', () => {
		const day = {
			...steps,
			variant: 'day',
			items: [
				{ ...step, time: '{streamTimes}', photo: 'media:6-visitor-welcome' },
				{ ...step, time: '9:15' }
			]
		};
		expect(ok(day)).toBe(true);
		expect(ok({ ...day, items: [{ ...step, time: 915 }] })).toBe(false);
		expect(ok({ ...day, items: [{ ...step, photo: '/x.jpg' }] })).toBe(false);
		expect(ok({ ...steps, variant: 'hourly' })).toBe(false);
	});

	it('accepts the moments layouts and rejects a bad one', () => {
		expect(ok({ ...moments, layout: 'band' })).toBe(true);
		expect(ok({ ...moments, layout: 'strip' })).toBe(true);
		expect(ok({ ...moments, layout: 'grid' })).toBe(false);
	});

	it('accepts the statement block and rejects bad fields', () => {
		const statement = {
			id: 'st',
			type: 'statement',
			eyebrow: 'Why it matters',
			lines: ['Nobody starts knowing how.', 'Everyone starts somewhere.'],
			closing: 'Come and see.',
			photos: [{ photo: null }, { photo: 'media:6-visitor-welcome' }]
		};
		expect(ok(statement)).toBe(true);
		const { photos: _p, ...bare } = statement;
		expect(ok(bare)).toBe(true);
		expect(ok({ ...statement, lines: ['a', 'b', 'c', 'd', 'e'] })).toBe(false);
		expect(ok({ ...statement, eyebrow: 3 })).toBe(false);
		expect(ok({ ...statement, photos: Array.from({ length: 5 }, () => ({ photo: null })) })).toBe(
			false
		);
		expect(ok({ ...statement, photos: [{ photo: '/x.jpg' }] })).toBe(false);
	});

	it('accepts stack steps with what-happens lines and a drawn screen', () => {
		const item = {
			title: 'Before',
			text: 'Send the form.',
			meta: '',
			icon: '',
			tags: [],
			photo: null,
			link: null
		};
		const stack = {
			id: 'sunday',
			type: 'steps',
			variant: 'stack',
			items: [{ ...item, points: ['One', 'Two'], screen: 'welcome' }],
			asideTitle: '',
			asideText: '',
			endText: '',
			note: '',
			ask: ''
		};
		expect(ok(stack)).toBe(true);
		expect(ok({ ...stack, items: [item] })).toBe(true);
		expect(ok({ ...stack, items: [{ ...item, points: ['1', '2', '3', '4', '5'] }] })).toBe(false);
		expect(ok({ ...stack, items: [{ ...item, screen: 'inbox' }] })).toBe(false);
	});

	it('accepts Where and a line of directions on a stack step', () => {
		const item = {
			title: 'On the day',
			text: 'Sit beside the person doing the job.',
			meta: '',
			icon: '',
			tags: [],
			photo: null,
			link: null,
			time: '{streamTimes}'
		};
		const stack = {
			id: 'sunday',
			type: 'steps',
			variant: 'stack',
			items: [item],
			asideTitle: '',
			asideText: '',
			endText: '',
			note: '',
			ask: ''
		};
		expect(ok({ ...stack, items: [{ ...item, place: '{rooms}' }] })).toBe(true);
		expect(ok({ ...stack, items: [{ ...item, place: '{rooms}', find: '' }] })).toBe(true);
		expect(
			ok({ ...stack, items: [{ ...item, place: '{rooms}', find: 'Use the side door.' }] })
		).toBe(true);
		expect(ok({ ...stack, items: [{ ...item, find: 'x'.repeat(161) }] })).toBe(false);
		expect(ok({ ...stack, items: [{ ...item, place: 7 }] })).toBe(false);
	});

	it('fills {rooms} and leaves an unknown token alone', () => {
		expect(fillTokens('{rooms}', { rooms: 'Room A and Room B' })).toBe('Room A and Room B');
		expect(fillTokens('{rooms}', { rooms: '' })).toBe('');
		expect(fillTokens('{room}', { rooms: 'Room A' })).toBe('{room}');
	});

	it('accepts a "when it happens" label on a hub step, up to 40 characters', () => {
		const hub = {
			id: 'path',
			type: 'hubPreview',
			variant: 'cards',
			title: 'A look inside',
			lede: '',
			steps: [{ title: 'Watch', text: 'A short lesson.', when: 'At home, any time' }],
			screens: [],
			note: ''
		};
		expect(ok(hub)).toBe(true);
		expect(ok({ ...hub, steps: [{ title: 'Watch', text: 'A short lesson.' }] })).toBe(true);
		expect(
			ok({ ...hub, steps: [{ title: 'Watch', text: 'A short lesson.', when: 'x'.repeat(41) }] })
		).toBe(false);
	});

	it('accepts the hub preview and rejects bad fields', () => {
		const hub = {
			id: 'hp',
			type: 'hubPreview',
			title: 'A look inside',
			lede: 'What the team sees.',
			steps: [{ title: 'Sign in', text: 'With your email.' }],
			screens: [
				{ screen: 'path', caption: 'Your path' },
				{ screen: 'thisSunday', caption: 'This Sunday' }
			],
			note: 'Drawn, not real.'
		};
		expect(ok(hub)).toBe(true);
		for (const screen of HUB_SCREENS)
			expect(ok({ ...hub, screens: [{ screen, caption: '' }] }), screen).toBe(true);
		// Cards style: "what you get" lines per step and the Inside the app explorer.
		const stop = { screen: 'live', title: 'Live', text: 'The order on your phone.' };
		const rich = {
			...hub,
			steps: [{ title: 'Watch', text: 'A lesson.', points: ['One', 'Two', 'Three'] }],
			tourTitle: 'Inside the app',
			tour: [stop]
		};
		expect(ok(rich)).toBe(true);
		expect(ok({ ...rich, steps: [{ ...rich.steps[0], points: ['1', '2', '3', '4'] }] })).toBe(
			false
		);
		expect(ok({ ...rich, tour: Array.from({ length: 7 }, () => stop) })).toBe(false);
		expect(ok({ ...rich, tour: [{ ...stop, screen: 'inbox' }] })).toBe(false);
		expect(ok({ ...rich, tour: [{ ...stop, text: 3 }] })).toBe(false);
		expect(ok({ ...hub, screens: [{ screen: 'inbox', caption: '' }] })).toBe(false);
		const five = Array.from({ length: 5 }, () => ({ screen: 'path', caption: '' }));
		expect(ok({ ...hub, screens: five })).toBe(false);
		const four = Array.from({ length: 4 }, () => ({ title: 'T', text: 'W' }));
		expect(ok({ ...hub, steps: four })).toBe(false);
		expect(ok({ ...hub, note: null })).toBe(false);
	});

	it('accepts the voices block and rejects bad fields', () => {
		const voices = {
			id: 'v',
			type: 'voices',
			title: 'From the team',
			photo: null,
			items: [{ quote: 'Placeholder quote one.', role: 'Sam' }]
		};
		expect(ok(voices)).toBe(true);
		const { photo: _p, ...bare } = voices;
		expect(ok(bare)).toBe(true);
		const full = Array.from({ length: VOICES_MAX }, () => voices.items[0]);
		expect(ok({ ...voices, items: full })).toBe(true);
		expect(ok({ ...voices, items: [...full, voices.items[0]] })).toBe(false);
		// A quote and its credit are kept to what the layout holds.
		const quote = 'x'.repeat(QUOTE_MAX);
		const role = 'y'.repeat(CREDIT_MAX);
		expect(ok({ ...voices, items: [{ quote, role }] })).toBe(true);
		expect(ok({ ...voices, items: [{ quote: quote + 'x', role }] })).toBe(false);
		expect(ok({ ...voices, items: [{ quote, role: role + 'y' }] })).toBe(false);
		expect(ok({ ...voices, items: [{ quote: 'Placeholder.', role: '' }] })).toBe(true);
		expect(ok({ ...voices, items: [{ quote: 'Hi' }] })).toBe(false);
		expect(ok({ ...voices, photo: '/x.jpg' })).toBe(false);
	});

	it('draws only the quotes with words, and steps round them', () => {
		const items = [
			{ quote: '  Placeholder one. ', role: ' Sam ' },
			{ quote: '   ', role: 'Pat' },
			{ quote: 'Placeholder two.', role: '' }
		];
		expect(voiceItems(items)).toEqual([
			{ quote: 'Placeholder one.', role: 'Sam' },
			{ quote: 'Placeholder two.', role: '' }
		]);
		const many = Array.from({ length: VOICES_MAX + 2 }, (_, i) => ({ quote: `Q${i}`, role: '' }));
		expect(voiceItems(many)).toHaveLength(VOICES_MAX);
		expect(stepVoice(0, 1, 5)).toBe(1);
		expect(stepVoice(4, 1, 5)).toBe(0);
		expect(stepVoice(0, -1, 5)).toBe(4);
		expect(stepVoice(0, 1, 1)).toBe(0);
		expect(stepVoice(0, 1, 0)).toBe(0);
	});

	it('accepts the recruiting blocks and rejects bad fields', () => {
		const bench = {
			id: 'b',
			type: 'bench',
			title: 'Who does each job',
			lede: 'Counted from the rota.',
			wantedText: 'Help wanted',
			roomText: 'Room for more',
			button: { label: 'Try', href: '/try' }
		};
		expect(ok(bench)).toBe(true);
		expect(ok({ ...bench, button: { label: 'x', href: 'javascript:alert(1)' } })).toBe(false);
		const { roomText: _r, ...noRoom } = bench;
		expect(ok(noRoom)).toBe(false);

		const figures = {
			id: 'n',
			type: 'figures',
			eyebrow: 'Room for you',
			title: 'Numbers',
			items: [{ figure: 'trained', label: 'Trainings complete' }],
			note: ''
		};
		expect(ok(figures)).toBe(true);
		expect(ok({ ...figures, items: [{ figure: 'people', label: 'x' }] })).toBe(false);
		expect(ok({ ...figures, items: Array.from({ length: 5 }, () => figures.items[0]) })).toBe(
			false
		);

		const shadow = {
			id: 's',
			type: 'shadowSundays',
			title: 'Sundays you could shadow',
			lede: '',
			count: 4,
			emptyText: 'No dates yet.',
			button: { label: 'Any Sunday', href: '/try' }
		};
		expect(ok(shadow)).toBe(true);
		const { count: _c, ...noCount } = shadow;
		expect(ok(noCount)).toBe(true);
		expect(ok({ ...shadow, count: 12 })).toBe(false);
		expect(ok({ ...shadow, count: 1 })).toBe(false);

		const job = {
			key: 'sound',
			name: 'Sound',
			text: 'What it is.',
			time: 'One service',
			when: '',
			need: '',
			cta: '',
			photo: null
		};
		const room = {
			id: 'cr',
			type: 'controlRoom',
			title: 'How a Sunday goes out',
			lede: 'A path.',
			stages: [
				{ label: 'Mics', text: 'In.', lane: 'Sound' },
				{ label: 'Desk', text: 'Mixed.', job: 'sound', lane: 'Sound' }
			],
			jobs: [job]
		};
		expect(ok(room)).toBe(true);
		// The eyebrow, a stage's job and lane, and the wanted word may all be missing (stored pages).
		expect(ok({ ...room, stages: [{ label: 'Mics', text: 'In.' }] })).toBe(true);
		expect(ok({ ...room, stages: [{ label: 'Mics', text: 'In.', job: 'organ' }] })).toBe(false);
		expect(ok({ ...room, jobs: [{ ...job, key: 'organ' }] })).toBe(false);
		expect(ok({ ...room, stages: Array.from({ length: 13 }, () => room.stages[0]) })).toBe(false);

		const first = {
			id: 'sunday',
			type: 'firstSunday',
			title: 'Your first Sunday',
			lede: '',
			steps: [{ title: 'Before', text: 'Send the form.' }],
			datesTitle: 'Sundays you could shadow',
			emptyText: 'No dates yet.',
			button: { label: 'Any Sunday', href: '/try' },
			pathTitle: 'Then your path',
			path: [{ title: 'Watch', when: 'At home', text: 'Short lessons.' }]
		};
		expect(ok(first)).toBe(true);
		expect(
			ok({ ...first, count: 6, steps: [{ ...first.steps[0], points: ['a'], meta: 'b' }] })
		).toBe(true);
		expect(ok({ ...first, count: 12 })).toBe(false);
		expect(ok({ ...first, button: { label: 'x', href: 'javascript:alert(1)' } })).toBe(false);
		expect(ok({ ...first, steps: Array.from({ length: 5 }, () => first.steps[0]) })).toBe(false);

		const perks = {
			id: 'p',
			type: 'perks',
			title: 'What you get',
			lede: '',
			items: [{ title: 'Skills', text: 'Real gear.' }],
			link: { label: 'Under 18?', href: '#questions' }
		};
		expect(ok(perks)).toBe(true);
		expect(ok({ ...perks, link: null })).toBe(true);
		expect(ok({ ...perks, items: Array.from({ length: 7 }, () => perks.items[0]) })).toBe(false);
		expect(ok({ ...perks, items: [{ title: 'Skills' }] })).toBe(false);
		expect(ok({ ...perks, art: 'booth' })).toBe(true);
		expect(ok({ ...perks, art: 'the moon' })).toBe(false);

		const stage = {
			id: 'l',
			type: 'liveStage',
			liveTitle: 'Live now',
			offTitle: 'Off air',
			offText: 'Back on Sunday.',
			buttons: [{ label: 'Past services', href: 'https://example.com/media' }],
			note: ''
		};
		expect(ok(stage)).toBe(true);
		const four = Array.from({ length: 4 }, () => stage.buttons[0]);
		expect(ok({ ...stage, buttons: four })).toBe(false);
		expect(ok({ ...stage, buttons: [{ label: 'x', href: 'data:text/html,hi' }] })).toBe(false);
	});

	it('accepts the Subsplash sermons block and rejects bad fields', () => {
		const sermons = {
			id: 'sermons',
			type: 'sermons',
			title: 'Latest sermons',
			lede: 'Catch up.',
			count: 3,
			link: { label: 'Every sermon', href: 'https://subsplash.com/u/example/media' }
		};
		expect(ok(sermons)).toBe(true);
		expect(ok({ ...sermons, link: null })).toBe(true);
		const { count: _c, ...noCount } = sermons;
		expect(ok(noCount)).toBe(true);
		expect(ok({ ...sermons, count: 0 })).toBe(false);
		expect(ok({ ...sermons, count: 7 })).toBe(false);
		expect(ok({ ...sermons, link: { label: 'x', href: 'javascript:alert(1)' } })).toBe(false);
		// The sermons themselves are live data, never stored in the page.
		expect(ok({ ...sermons, items: [{ title: 'frozen' }] })).toBe(false);
	});

	it('gives every new block a plain-words entry', () => {
		for (const type of [
			'statement',
			'hubPreview',
			'voices',
			'bench',
			'figures',
			'shadowSundays',
			'controlRoom',
			'firstSunday',
			'perks',
			'liveStage'
		] as const)
			expect(BLOCKS[type].fields.length).toBeGreaterThan(0);
	});
});

describe('registry', () => {
	it('describes every block type in plain words', () => {
		for (const type of BLOCK_TYPES) {
			expect(BLOCKS[type].label.length).toBeGreaterThan(0);
			expect(BLOCKS[type].fields.length).toBeGreaterThan(0);
			for (const f of BLOCKS[type].fields) {
				if (f.kind === 'select') expect(f.options?.length).toBeGreaterThan(0);
				if (f.kind === 'items') expect(f.of?.length).toBeGreaterThan(0);
			}
		}
	});
});

describe('inline text', () => {
	it('reads links, bold and italics, and nothing else', () => {
		expect(parseInline('**Ready now?** [Try a Sunday](/try): go *now*.')).toEqual([
			{ kind: 'strong', children: [{ kind: 'text', text: 'Ready now?' }] },
			{ kind: 'text', text: ' ' },
			{
				kind: 'link',
				href: '/try',
				external: false,
				children: [{ kind: 'text', text: 'Try a Sunday' }]
			},
			{ kind: 'text', text: ': go ' },
			{ kind: 'em', children: [{ kind: 'text', text: 'now' }] },
			{ kind: 'text', text: '.' }
		]);
	});

	it('opens links that leave the hub in a new tab', () => {
		const [n] = parseInline('[YouTube](https://www.youtube.com/@Churchfront)');
		expect(n).toMatchObject({ kind: 'link', external: true });
	});

	it('keeps HTML and odd links as plain words, unescaped', () => {
		expect(parseInline("Pat's <b>desk</b> & more")).toEqual([
			{ kind: 'text', text: "Pat's <b>desk</b> & more" }
		]);
		expect(inlinePlain('[click](javascript:alert(1))')).toBe('click');
		expect(parseInline('[away](//evil.example)')).toEqual([{ kind: 'text', text: 'away' }]);
		expect(parseInline('[mail](mailto:a@b.c)')[0]).toMatchObject({ kind: 'link' });
		expect(parseInline('[click](javascript:alert(1))').some((n) => n.kind === 'link')).toBe(false);
	});
});

describe('tokens', () => {
	it('fills known tokens and leaves the rest alone', () => {
		expect(fillTokens('Live at {liveTime}.', { liveTime: '11:00' })).toBe('Live at 11:00.');
		expect(fillTokens('Learn {job} at home', { job: 'Sound' })).toBe('Learn Sound at home');
		expect(fillTokens('{job} and {other}', { job: 'Sound' })).toBe('Sound and {other}');
		expect(fillTokens('No value: {streamTimes}', {})).toBe('No value: {streamTimes}');
	});

	it('fills {coordinators} through a whole page, leaving other tokens alone', () => {
		const page = {
			blocks: [{ lede: 'Ask {coordinators} about {job}.', items: ['{coordinators}', 3] }]
		};
		expect(fillPageTokens(page, { coordinators: 'Sam, Pat or Jordan' })).toEqual({
			blocks: [{ lede: 'Ask Sam, Pat or Jordan about {job}.', items: ['Sam, Pat or Jordan', 3] }]
		});
		expect(fillTokens('{coordinators}', {})).toBe('{coordinators}');
	});
});

describe('photo refs', () => {
	it('resolve to the same static photo the pages used before', () => {
		expect(mediaRef(photos.hero)).toBe('media:1-home-hero-sanctuary');
		expect(resolvePhoto('media:1-home-hero-sanctuary')).toBe(photos.hero);
		expect(resolvePhoto('media:not-a-photo')).toBeUndefined();
		expect(resolvePhoto(null)).toBeUndefined();
		expect(mediaRef(undefined)).toBeNull();
		expect(isMediaRef('media:Bad Id')).toBe(false);
	});
});
