// The pure part of scripts/dev-seed.mjs: placeholder rows for the LOCAL database, as SQL text.
// Placeholder names only (Sam, Pat, Jordan), no real content. Every statement is insert-only
// with a fixed id or slug and ON CONFLICT DO NOTHING (revisions are guarded too), so a re-run
// adds nothing and a row a person has edited is never touched.
import { deflateSync } from 'node:zlib';
import { bumpSql } from './data-version-lib.mjs';

export const SEED_NAME = 'Dev seed';
/** The fixture volunteer (fixtures/snapshot.json) whose progress is seeded. */
export const SEED_PERSON = 'Sam';
export const SEED_MEDIA_IDS = [
	'seed-picture-hall',
	'seed-picture-booth',
	'seed-picture-stage',
	'seed-picture-singers'
];
/** Two placeholder clips for the video review (tiny files with no picture in them). */
export const SEED_VIDEO_IDS = ['seed-video-cut-1', 'seed-video-cut-2'];
/** The brand kit's placeholder logo file (32 hex characters, as the upload makes them). */
export const SEED_BRAND_FILE = `5eed${'0'.repeat(27)}1`;
/** Fixed ids of the seeded record pages (scripts/ui-routes.mjs opens them). */
export const SEED_GALLERY = '5eed0000000a11e1';
export const SEED_SIGNAL_MAP = 'sgnmap';
export const SEED_SHOTS_MAP = 'shtmap';
export const SEED_PLAN = 'seedplan2';
export const SEED_REVIEW = 'rv5eed00000001';
export const SEED_ROOM = 'room:seedplanning2';
export const SEED_MEDIA_WIDTH = 640;
/** Chat build A2: four pictures (the mosaic), a PDF and a voice message in local R2. */
export const SEED_CHAT_FILES = [
	'f_5eed000000000001',
	'f_5eed000000000002',
	'f_5eed000000000003',
	'f_5eed000000000004'
];
export const SEED_CHAT_PDF = 'f_5eed000000000005';
export const SEED_CHAT_VOICE = 'f_5eed000000000006';
export const SEED_CHAT_PREVIEW = 'lp_5eed000000000001';
export const SEED_MEDIA_HEIGHT = 400;

const q = (v) =>
	`'${String(v ?? '')
		.replaceAll("'", "''")
		.replaceAll('\0', '')}'`;
const j = (v) => q(JSON.stringify(v));
const day = (now, plus) => new Date(now.getTime() + plus * 86_400_000).toISOString().slice(0, 10);
const mondayOf = (d) => {
	const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
	x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
	return x.toISOString().slice(0, 10);
};

/** A solid-colour PNG (no dependencies), for the picture placeholders in local R2. */
export function placeholderPng(width, height, [r, g, b]) {
	const crcTable = Array.from({ length: 256 }, (_, n) => {
		let c = n;
		for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
		return c >>> 0;
	});
	const crc = (buf) => {
		let c = 0xffffffff;
		for (const x of buf) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8);
		return (c ^ 0xffffffff) >>> 0;
	};
	const chunk = (type, data) => {
		const len = Buffer.alloc(4);
		len.writeUInt32BE(data.length);
		const body = Buffer.concat([Buffer.from(type), data]);
		const sum = Buffer.alloc(4);
		sum.writeUInt32BE(crc(body));
		return Buffer.concat([len, body, sum]);
	};
	const head = Buffer.alloc(13);
	head.writeUInt32BE(width, 0);
	head.writeUInt32BE(height, 4);
	head.set([8, 2, 0, 0, 0], 8); // 8-bit RGB
	const row = Buffer.alloc(1 + width * 3);
	for (let x = 0; x < width; x++) row.set([r, g, b], 1 + x * 3);
	const raw = Buffer.concat(Array.from({ length: height }, () => row));
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk('IHDR', head),
		chunk('IDAT', deflateSync(raw)),
		chunk('IEND', Buffer.alloc(0))
	]);
}

// One insert-only row: INSERT OR IGNORE, so a fixed id, or any other unique rule a hand-made
// local row already holds, leaves what is there alone. `when` guards a child row whose parent
// may have been skipped that way.
const sqlv = (v) =>
	v === null || v === undefined
		? 'NULL'
		: typeof v === 'number'
			? String(v)
			: typeof v === 'object'
				? j(v)
				: q(v);
function ins(table, row, when) {
	const cols = Object.keys(row);
	return `INSERT OR IGNORE INTO ${table} (${cols.join(', ')}) SELECT ${cols
		.map((c) => sqlv(row[c]))
		.join(', ')}${when ? ` WHERE ${when}` : ''};`;
}
const has = (table, id) => `EXISTS (SELECT 1 FROM ${table} WHERE id = ${q(id)})`;
const utcDay = (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
/** The Sunday on or after today, plus whole weeks. */
const sundayAhead = (now, weeks = 0) => {
	const x = utcDay(now);
	x.setUTCDate(x.getUTCDate() + ((7 - x.getUTCDay()) % 7) + 7 * weeks);
	return x.toISOString().slice(0, 10);
};
/** The last Sunday before today (1), the one before that (2), and so on. */
const sundayBack = (now, n = 1) => {
	const x = utcDay(now);
	x.setUTCDate(x.getUTCDate() - (x.getUTCDay() || 7) - 7 * (n - 1));
	return x.toISOString().slice(0, 10);
};
// The same key src/lib/licensing.ts makes from a song title.
const titleKey = (t) =>
	t
		.normalize('NFKD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();

/**
 * A tiny placeholder MP4 (the boxes the media library reads and an empty mdat). It holds no
 * picture and will not play: the review page gets a file to ask for, nothing more.
 */
export function placeholderMp4(width = 1280, height = 720, seconds = 8) {
	const box = (type, ...parts) => {
		const len = Buffer.alloc(4);
		len.writeUInt32BE(8 + parts.reduce((n, p) => n + p.length, 0));
		return Buffer.concat([len, Buffer.from(type), ...parts]);
	};
	const bytes = (n, write) => {
		const b = Buffer.alloc(n);
		write?.(b);
		return b;
	};
	const ftyp = box(
		'ftyp',
		Buffer.from('isom'),
		bytes(4, (b) => b.writeUInt32BE(512)),
		Buffer.from('isomavc1')
	);
	const mvhd = bytes(100, (b) => {
		b.writeUInt32BE(600, 12);
		b.writeUInt32BE(seconds * 600, 16);
	});
	const tkhd = bytes(84, (b) => {
		b.writeUInt32BE(width * 65536, 76);
		b.writeUInt32BE(height * 65536, 80);
	});
	const hdlr = bytes(25, (b) => b.write('vide', 8));
	const stsd = box(
		'stsd',
		bytes(8, (b) => b.writeUInt32BE(1, 4)),
		box('avc1', Buffer.alloc(78))
	);
	const trak = box(
		'trak',
		box('tkhd', tkhd),
		box('mdia', box('hdlr', hdlr), box('minf', box('stbl', stsd)))
	);
	return Buffer.concat([ftyp, box('moov', box('mvhd', mvhd), trak), box('mdat', Buffer.alloc(64))]);
}

const BRAND_LOGO_NAME = 'placeholder-logo.png';
const brandLogoPng = () => placeholderPng(320, 120, [70, 96, 120]);

/** Every file the seed puts in local R2 (bucket MEDIA): key, content type and bytes. */
export function seedFiles() {
	const colours = [
		[88, 110, 140],
		[140, 110, 88],
		[96, 128, 104],
		[128, 96, 124]
	];
	return [
		...SEED_MEDIA_IDS.map((id, i) => ({
			key: `media/${id}/${SEED_MEDIA_WIDTH}.jpg`,
			type: 'image/png',
			body: placeholderPng(SEED_MEDIA_WIDTH, SEED_MEDIA_HEIGHT, colours[i])
		})),
		...SEED_VIDEO_IDS.map((id) => ({
			key: `media/${id}/video.mp4`,
			type: 'video/mp4',
			body: placeholderMp4()
		})),
		...SEED_CHAT_FILES.map((id, i) => ({
			key: `chat/files/${id}`,
			type: 'image/png',
			body: placeholderPng(SEED_MEDIA_WIDTH, SEED_MEDIA_HEIGHT, colours[i])
		})),
		{
			key: `chat/files/${SEED_CHAT_PDF}`,
			type: 'application/pdf',
			body: Buffer.from('%PDF-1.4\n% placeholder\n%%EOF\n')
		},
		{
			key: `chat/files/${SEED_CHAT_VOICE}`,
			type: 'audio/webm',
			body: Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0])
		},
		{
			key: `chat/previews/${SEED_CHAT_PREVIEW}`,
			type: 'image/png',
			body: placeholderPng(SEED_MEDIA_WIDTH, 336, [96, 112, 136])
		},
		{
			key: `brand/${SEED_BRAND_FILE}/${BRAND_LOGO_NAME}`,
			type: 'image/png',
			body: brandLogoPng()
		}
	];
}

function documentSql(kind, slug, title, body, meta, now, { published = true } = {}) {
	const at = q(now.toISOString());
	const m = j(meta);
	const pub = published
		? `${q(title)}, ${q(body)}, ${m}, ${at}, ${q(SEED_NAME)}`
		: 'NULL, NULL, NULL, NULL, NULL';
	return [
		`INSERT INTO documents (id, kind, slug, status, title, body, meta, published_title, published_body, published_meta, published_at, published_by, created_at, created_by, updated_at, updated_by) VALUES (${q(`seed-${kind}-${slug}`)}, ${q(kind)}, ${q(slug)}, ${q(published ? 'published' : 'draft')}, ${q(title)}, ${q(body)}, ${m}, ${pub}, ${at}, ${q(SEED_NAME)}, ${at}, ${q(SEED_NAME)}) ON CONFLICT (kind, slug) DO NOTHING;`,
		`INSERT INTO document_revisions (document_id, action, title, body, meta, note, edited_by, edited_at) SELECT id, 'create', title, body, meta, ${q('Local dev seed')}, ${q(SEED_NAME)}, ${at} FROM documents WHERE kind = ${q(kind)} AND slug = ${q(slug)} AND NOT EXISTS (SELECT 1 FROM document_revisions r WHERE r.document_id = documents.id);`
	];
}

// Faith texts (docs/CHAT-NEXT-PLAN.md section 6), PLACEHOLDER words only, so home's reading card, the
// reading page and the Daily Office reader can be seen locally. The real public-domain texts come
// from scripts/faith-import.mjs, never from here.
function faithSeedSql(now) {
	const out = [];
	const add = (slug, title, meta) => out.push(...documentSql('faith', slug, title, '', meta, now));
	const days = (word) =>
		Object.fromEntries(
			Array.from({ length: 31 }, (_, i) => [
				String(i + 1).padStart(2, '0'),
				{
					ref: 'Psalm 23:1',
					text: `Placeholder ${word} reading for the day. It stands in for the real text, which the import script brings in.`
				}
			])
		);
	for (let m = 1; m <= 12; m++) {
		const mm = String(m).padStart(2, '0');
		add(`spurgeon-morning-${mm}`, `Morning ${mm}`, { days: days('morning') });
		add(`spurgeon-evening-${mm}`, `Evening ${mm}`, { days: days('evening') });
	}
	add('westminster-shorter-catechism', 'Shorter Catechism', {
		items: [1, 2, 3].map((n) => ({
			n,
			q: `Placeholder question ${n}?`,
			a: 'Placeholder answer that stands in for the real catechism text.',
			proofs: ['Romans 11:36']
		}))
	});
	add('creeds', 'Creeds', {
		items: [
			{ id: 'apostles', name: "The Apostles' Creed", text: 'Placeholder creed text.' },
			{ id: 'nicene', name: 'The Nicene Creed', text: 'Placeholder creed text.' }
		]
	});
	add('matthew-henry-prayer', 'A Method for Prayer', {
		items: [{ title: 'Adoration', text: 'Placeholder prayer text for the crew.' }]
	});
	add('bcp-collects', 'Collects', {
		items: Object.fromEntries(
			['advent-1', 'advent-2', 'advent-3', 'advent-4', 'christmas-1', 'epiphany-1'].map((k) => [
				k,
				{ title: 'Placeholder collect', text: 'Placeholder collect words for the week.' }
			])
		)
	});
	add('bcp-office', 'Daily Office', {
		offices: Object.fromEntries(
			['morning', 'noonday', 'evening', 'compline'].map((id) => [
				id,
				{
					name: id,
					parts: [
						{ heading: 'Opening', text: 'Placeholder opening words.' },
						{ heading: 'The prayers', text: 'Placeholder prayer words.' }
					]
				}
			])
		)
	});
	add('bcp-psalter-1', 'Psalter 1', {
		psalms: { 23: { title: 'Placeholder', text: 'Placeholder psalm text.' } }
	});
	return out;
}

function wikiSql(p, now) {
	const at = q(now.toISOString());
	const parent = p.parent ? `(SELECT id FROM wiki_pages WHERE slug = ${q(p.parent)})` : 'NULL';
	return [
		`INSERT INTO wiki_pages (id, slug, parent_id, position, title, summary, area, jobs, symptoms, ask, body, created_at, updated_at, updated_by) VALUES (${q(`seed-${p.slug.replaceAll('/', '-')}`)}, ${q(p.slug)}, ${parent}, ${p.position ?? 0}, ${q(p.title)}, ${q(p.summary ?? '')}, ${q(p.area)}, ${j(p.jobs ?? [])}, ${j(p.symptoms ?? [])}, ${q(p.ask ?? '')}, ${q(p.body)}, ${at}, ${at}, ${q(SEED_NAME)}) ON CONFLICT (slug) DO NOTHING;`,
		`INSERT INTO wiki_revisions (page_id, title, summary, body, meta, note, edited_by, edited_at) SELECT id, title, summary, body, '{}', ${q('Local dev seed')}, ${q(SEED_NAME)}, ${at} FROM wiki_pages WHERE slug = ${q(p.slug)} AND NOT EXISTS (SELECT 1 FROM wiki_revisions r WHERE r.page_id = wiki_pages.id);`
	];
}

const COURSE = 'seed-first-sunday';
// Placeholder questions: one of each kind in the first lesson's check, then the exam pool.
const BOOTH_CHECK = [
	{
		id: 'booth-one',
		type: 'one',
		prompt: 'Which of these is part of the booth?',
		choices: ['The sound desk', 'The car park', 'The kettle'],
		answer: 0,
		why: 'The sound desk is the centre of the booth.',
		checked: true
	},
	{
		id: 'booth-many',
		type: 'many',
		prompt: 'Which of these are in the booth? Choose all that apply.',
		choices: ['The slide computer', 'The camera switcher', 'A trampoline'],
		answer: [0, 1],
		why: 'The slide computer and the camera switcher both live there.',
		checked: false
	},
	{
		id: 'booth-order',
		type: 'order',
		prompt: 'Put these in the order you walk past them.',
		choices: ['The door', 'The sound desk', 'The slide computer'],
		why: 'You come in at the door, then the desk, then the computer.',
		checked: false
	}
];

const EXAM_POOL = [
	{
		id: 'first-step',
		type: 'one',
		prompt: 'What do you do first, ten minutes before the service?',
		choices: ['Switch everything on', 'Start the stream', 'Go home'],
		answer: 0,
		why: 'Everything else needs power first.',
		checked: true
	},
	{
		id: 'who-to-ask',
		type: 'one',
		prompt: 'Something looks wrong. What now?',
		choices: ['Ignore it', 'Ask a leader', 'Unplug everything'],
		answer: 1,
		why: 'Leaders would rather hear early.',
		checked: true
	},
	{
		id: 'exam-many',
		type: 'many',
		prompt: 'Which of these belong on a pre-service list? Choose all that apply.',
		choices: ['Check each microphone', 'Load the slides', 'Rearrange the chairs'],
		answer: [0, 1],
		why: 'Microphones and slides both need a check.',
		checked: false
	},
	{
		id: 'exam-order',
		type: 'order',
		prompt: 'Put the start of a service in order.',
		choices: ['Switch on the desk', 'Check a microphone', 'Open the doors'],
		why: 'Power first, then a test, then people arrive.',
		checked: false
	},
	{
		id: 'exam-one-a',
		type: 'one',
		prompt: 'Who can answer a question about the rota?',
		choices: ['A leader', 'Nobody', 'The projector'],
		answer: 0,
		why: 'Leaders run the rota.',
		checked: false
	},
	{
		id: 'exam-one-b',
		type: 'one',
		prompt: 'When is the best time to say you cannot make a Sunday?',
		choices: ['As early as you can', 'On the morning', 'Never'],
		answer: 0,
		why: 'Early notice gives time to find cover.',
		checked: false
	}
];

const LESSONS = [
	{
		id: 'the-booth',
		title: 'A tour of the booth',
		summary: 'Where things are and what each part does.',
		minutes: 6,
		body: 'This is placeholder lesson text for local screenshots.\n\n## What you will see\n\n- The sound desk\n- The slide computer\n- The camera switcher\n\nTake a moment to look at each one before the service.'
	},
	{
		id: 'before-service',
		title: 'Ten minutes before service',
		summary: 'A short list to run through before people arrive.',
		minutes: 8,
		body: 'More placeholder text.\n\n1. Switch everything on\n2. Check each microphone\n3. Load the slides\n\nIf something looks wrong, ask Pat or Jordan.'
	}
];

/** Every statement of the seed, in order. `now` only sets dates and timestamps. */
export function seedSql(now = new Date()) {
	const at = q(now.toISOString());
	const out = [];

	// Guides (wiki): a sound guide, a troubleshooting guide, and the course lessons.
	out.push(
		...wikiSql(
			{
				slug: 'seed-sound-basics',
				title: 'Sound desk basics',
				summary: 'Placeholder guide: turning the desk on and setting a level.',
				area: 'sound',
				jobs: ['sound'],
				ask: 'Ask Pat.',
				position: 900,
				body: 'Placeholder text for a guide page.\n\n## Turning it on\n\nSwitch on the desk, then the amplifiers.\n\n## Setting a level\n\n- Ask for a spoken test\n- Bring the fader up slowly\n- Stop when it sounds natural\n\n> [!tip] Placeholder tip\n> Write the levels down for next week.'
			},
			now
		),
		...wikiSql(
			{
				slug: 'seed-no-picture',
				title: 'The screen has no picture',
				summary: 'Placeholder troubleshooting guide.',
				area: 'troubleshooting',
				jobs: ['pp'],
				symptoms: ['Screen is blank', 'No slides showing'],
				ask: 'Ask Jordan.',
				position: 901,
				body: 'Placeholder text.\n\n1. Check the screen is on\n2. Check the cable at the back\n3. Restart the slide computer'
			},
			now
		),
		...wikiSql(
			{
				slug: 'learn',
				title: 'Course lessons',
				summary: 'The text of each lesson in the courses on Learn.',
				area: 'course',
				position: 900,
				body: 'Each page below is one lesson in a course.'
			},
			now
		),
		...wikiSql(
			{
				slug: `learn/${COURSE}`,
				parent: 'learn',
				title: 'Your first Sunday',
				summary: 'Placeholder course for local screenshots.',
				area: 'course',
				position: 1,
				body: 'Placeholder course summary.'
			},
			now
		),
		...LESSONS.flatMap((l, i) =>
			wikiSql(
				{
					slug: `learn/${COURSE}/${l.id}`,
					parent: `learn/${COURSE}`,
					title: l.title,
					summary: l.summary,
					area: 'course',
					position: i + 1,
					body: l.body
				},
				now
			)
		)
	);

	// Course document (published): a three-question check on the first lesson (one of each kind)
	// and an exam pool of six questions, four drawn per try. Some are left unchecked on purpose,
	// so the review list has something in it.
	out.push(
		...documentSql(
			'course',
			COURSE,
			'Your first Sunday',
			'',
			{
				summary: 'Placeholder course: find your way around the booth and get ready.',
				job: 'sound',
				level: 'Beginner',
				order: 90,
				lessons: LESSONS.map((l) => ({
					id: l.id,
					guide: `learn/${COURSE}/${l.id}`,
					minutes: l.minutes,
					links: [],
					...(l.id === 'the-booth' ? { check: { questions: BOOTH_CHECK } } : {})
				})),
				quiz: { passMark: 85, draw: 4, questions: EXAM_POOL }
			},
			now
		)
	);

	// Team news (one pinned) and a meeting, both published.
	out.push(
		...documentSql(
			'announcement',
			'seed-news-welcome',
			'Welcome to the new hub (placeholder)',
			'Placeholder news text for local screenshots.\n\n- First point\n- Second point',
			{ audience: 'all', pinUntil: day(now, 14) },
			now
		),
		...documentSql(
			'announcement',
			'seed-news-sound',
			'Sound team: new mic labels (placeholder)',
			'Placeholder text for a news item aimed at one job.',
			{ audience: 'Sound', pinUntil: null },
			now
		),
		...documentSql(
			'meeting',
			'seed-meeting-rehearsal',
			'Team catch-up (placeholder)',
			'Placeholder note for a meeting.',
			{ date: day(now, 9), start: '19:00', end: '20:00', place: 'Main Sanctuary', audience: 'all' },
			now
		)
	);

	// A checklist (the first numbered list is the steps; ids are the legacy positions).
	out.push(
		...documentSql(
			'checklist',
			'traditional-sound',
			'Traditional, Sound',
			'Placeholder checklist.\n\n1. Switch on the desk\n2. Check the pulpit microphone\n3. Check the wireless microphones\n4. Save the scene',
			{
				service: 'Traditional',
				role: 'Sound',
				minutes: 30,
				guide: 'seed-sound-basics',
				stepIds: ['0', '1', '2', '3']
			},
			now
		)
	);

	// Media library: two picture rows (files go into local R2 from the runner).
	[
		[
			'seed-picture-hall',
			'Hall (placeholder)',
			'A plain coloured panel standing in for a photo.',
			1
		],
		['seed-picture-booth', 'Booth (placeholder)', 'A second plain panel, not yet released.', 0],
		['seed-picture-stage', 'Stage (placeholder)', 'A third plain coloured panel.', 1],
		['seed-picture-singers', 'Singers (placeholder)', 'A fourth plain coloured panel.', 1]
	].forEach(([id, name, alt, released]) => {
		out.push(
			`INSERT INTO media (id, status, name, alt, caption, credit, mime, width, height, sizes, bytes, focal_x, focal_y, release_on_file, release_by, release_at, created_at, created_by, updated_at, updated_by) VALUES (${q(id)}, 'active', ${q(name)}, ${q(alt)}, '', '', 'image/png', ${SEED_MEDIA_WIDTH}, ${SEED_MEDIA_HEIGHT}, ${j([SEED_MEDIA_WIDTH])}, 0, 0.5, 0.5, ${released}, ${q(released ? 'Pat' : '')}, ${released ? at : 'NULL'}, ${at}, ${q(SEED_NAME)}, ${at}, ${q(SEED_NAME)}) ON CONFLICT (id) DO NOTHING;`,
			`INSERT INTO media_revisions (media_id, action, data, edited_by, edited_at) SELECT ${q(id)}, 'create', ${j({ name, alt, caption: '', credit: '' })}, ${q(SEED_NAME)}, ${at} WHERE EXISTS (SELECT 1 FROM media WHERE id = ${q(id)}) AND NOT EXISTS (SELECT 1 FROM media_revisions WHERE media_id = ${q(id)});`
		);
	});

	// Gear and a fault.
	out.push(
		`INSERT INTO gear (id, name, kind, job, room, purpose, guides, model, links, panel, state, notes, created_by, created_at, updated_by, updated_at) VALUES ('d3sk42', 'Main desk (placeholder)', 'desk', 'sound', 'Main Sanctuary', 'Placeholder purpose: mixes the room.', ${j(['seed-sound-basics'])}, 'Placeholder Desk 32', ${j(
			[
				{ label: 'Operation manual', kind: 'manual', url: 'https://example.com/manual' },
				{ label: 'Quick start', kind: 'quickstart', url: 'https://example.com/quick-start' },
				{ label: 'Support', kind: 'support', url: 'https://example.com/support' }
			]
		)}, 'atem-sdi-pro-iso', 'working', '', ${q(SEED_NAME)}, ${at}, ${q(SEED_NAME)}, ${at}) ON CONFLICT (id) DO NOTHING;`,
		`INSERT INTO gear (id, name, kind, job, room, purpose, guides, state, notes, created_by, created_at, updated_by, updated_at) VALUES ('m9c4k2', 'Pulpit microphone (placeholder)', 'mic', 'sound', 'Main Sanctuary', 'Placeholder purpose.', '[]', 'watch', '', ${q(SEED_NAME)}, ${at}, ${q(SEED_NAME)}, ${at}) ON CONFLICT (id) DO NOTHING;`,
		`INSERT INTO faults (id, gear_id, card, step, what, happened_at, service, stopping, person, state, created_at, updated_at, updated_by) VALUES ('seed-fault-mic', 'm9c4k2', '', NULL, 'Placeholder fault: crackles when moved.', ${at}, 'Traditional', 0, ${q(SEED_PERSON)}, 'new', ${at}, ${at}, ${q(SEED_NAME)}) ON CONFLICT (id) DO NOTHING;`
	);

	// Shoots: one open with Pat claimed, one open and free.
	out.push(
		`INSERT INTO shoots (id, date, start, end_time, title, place, kind, needs, brief, status, created_by, created_at, updated_at) VALUES ('seed-shoot-picnic', ${q(day(now, 12))}, '12:30', '14:00', 'Church picnic (placeholder)', 'The park', 'both', 2, 'Placeholder brief: candid shots and a short clip.', 'open', ${q(SEED_NAME)}, ${at}, ${at}) ON CONFLICT (id) DO NOTHING;`,
		`INSERT INTO shoots (id, date, start, end_time, title, place, kind, needs, brief, status, created_by, created_at, updated_at) VALUES ('seed-shoot-band', ${q(day(now, 19))}, '18:00', '19:30', 'Band rehearsal (placeholder)', 'Main Sanctuary', 'photo', 1, 'Placeholder brief.', 'open', ${q(SEED_NAME)}, ${at}, ${at}) ON CONFLICT (id) DO NOTHING;`,
		`INSERT INTO shoot_claims (shoot_id, person, job, claimed_at) SELECT 'seed-shoot-picnic', 'Pat', 'photo', ${at} WHERE NOT EXISTS (SELECT 1 FROM shoot_claims WHERE shoot_id = 'seed-shoot-picnic' AND person = 'Pat');`
	);

	// Two shoots already done, so the Pipeline view has rows: one with pictures uploaded (one
	// released, one still waiting on its release), one with nothing uploaded yet.
	out.push(
		`INSERT INTO shoots (id, date, start, end_time, title, place, kind, needs, brief, status, created_by, created_at, updated_at) VALUES ('seed-shoot-carols', ${q(day(now, -6))}, '17:00', '18:30', 'Carol evening (placeholder)', 'Main Sanctuary', 'photo', 1, 'Placeholder brief.', 'open', ${q(SEED_NAME)}, ${at}, ${at}) ON CONFLICT (id) DO NOTHING;`,
		`INSERT INTO shoots (id, date, start, end_time, title, place, kind, needs, brief, status, created_by, created_at, updated_at) VALUES ('seed-shoot-lunch', ${q(day(now, -13))}, '12:00', '13:30', 'Harvest lunch (placeholder)', 'The hall', 'photo', 1, 'Placeholder brief.', 'open', ${q(SEED_NAME)}, ${at}, ${at}) ON CONFLICT (id) DO NOTHING;`,
		`INSERT INTO shoot_claims (shoot_id, person, job, claimed_at, uploaded_at) SELECT 'seed-shoot-carols', 'Sam', 'photo', ${at}, ${at} WHERE NOT EXISTS (SELECT 1 FROM shoot_claims WHERE shoot_id = 'seed-shoot-carols' AND person = 'Sam');`,
		`INSERT INTO shoot_claims (shoot_id, person, job, claimed_at) SELECT 'seed-shoot-lunch', 'Jordan', 'photo', ${at} WHERE NOT EXISTS (SELECT 1 FROM shoot_claims WHERE shoot_id = 'seed-shoot-lunch' AND person = 'Jordan');`,
		`UPDATE media SET shoot_id = 'seed-shoot-carols' WHERE id IN ('seed-picture-hall', 'seed-picture-booth') AND shoot_id IS NULL;`
	);

	// The social desk: a sample week (this week's board). One idea, one being made by Sam, one
	// ready (a released picture), one posted, and one waiting on a picture not yet released.
	const wk = mondayOf(now);
	const wd = (n) => day(new Date(`${wk}T12:00:00Z`), n);
	[
		['seed-post-quote', 1, 'quote', 'Sermon quote (placeholder)', 'idea', null, [], ''],
		['seed-post-clip', 2, 'clip', 'Sermon clip (placeholder)', 'making', SEED_PERSON, [], ''],
		[
			'seed-post-photos',
			3,
			'photo-dump',
			'Sunday photos (placeholder)',
			'ready',
			'Pat',
			['seed-picture-hall'],
			'Placeholder caption: a good morning together.'
		],
		[
			'seed-post-event',
			0,
			'event',
			'Picnic invite (placeholder)',
			'posted',
			'Pat',
			[],
			'Placeholder caption: come along.'
		],
		[
			'seed-post-booth',
			4,
			'spotlight',
			'Booth spotlight (placeholder)',
			'making',
			'Pat',
			['seed-picture-booth'],
			''
		]
	].forEach(([id, plus, format, title, state, maker, media, caption]) => {
		const posted = state === 'posted';
		out.push(
			`INSERT INTO social_posts (id, week, day, format, platform, title, state, maker, caption, media, posted_at, posted_by, created_by, created_at, updated_by, updated_at) VALUES (${q(id)}, ${q(wk)}, ${q(wd(plus))}, ${q(format)}, 'both', ${q(title)}, ${q(state)}, ${maker ? q(maker) : 'NULL'}, ${q(caption)}, ${j(media)}, ${posted ? at : 'NULL'}, ${posted ? q('Pat') : 'NULL'}, ${q(SEED_NAME)}, ${at}, ${q(SEED_NAME)}, ${at}) ON CONFLICT (id) DO NOTHING;`
		);
	});

	// The youth account (local only: the seed refuses a remote database). The hub setting is
	// switched on, a placeholder student (creator) and adult (approver) are granted, and four
	// youth cards sit on this week's youth board: waiting for a check, sent back with a note,
	// approved (Ready to post) and posted. Placeholder names and words only.
	out.push(
		...documentSql(
			'settings',
			'hub',
			'Hub settings',
			'',
			{ youthAccount: true, teamFocus: true, teamChat: true, bandRota: true },
			now
		),
		`INSERT INTO role_grants (subject, kind, role, granted_by, granted_at, name) SELECT 'jordan@example.com', 'email', 'youthCreator', ${q(SEED_NAME)}, ${at}, 'Jordan' WHERE NOT EXISTS (SELECT 1 FROM role_grants WHERE kind = 'email' AND subject = 'jordan@example.com' AND role = 'youthCreator' AND revoked_at IS NULL);`,
		`INSERT INTO role_grants (subject, kind, role, granted_by, granted_at, name) SELECT 'pat@example.com', 'email', 'youthApprover', ${q(SEED_NAME)}, ${at}, 'Pat' WHERE NOT EXISTS (SELECT 1 FROM role_grants WHERE kind = 'email' AND subject = 'pat@example.com' AND role = 'youthApprover' AND revoked_at IS NULL);`
	);
	// Sign-in personas shaped like the live data (2026-12-15 access check, src/lib/server/access-live-shapes.spec.ts):
	// an AV-only leader (Morgan: an av_leaders row, which is Setup C10, plus its team_members copy
	// exactly as addLeader writes both), someone in AV and Creative (Casey: Roster person plus a stored
	// Creative member row) and a guest editor (a grant, no team, off the rota). Sign in as them with
	// `node scripts/dev-session.mjs morgan@example.com` and so on. A placeholder person added to the
	// fixture any other way (say, an av:lead team row) is a different shape from the live one.
	out.push(
		`INSERT OR IGNORE INTO av_leaders (rota, changed_at, changed_by) VALUES ('Morgan', ${at}, 'hub');`,
		`INSERT INTO team_members (subject, kind, team, level, source, granted_by, granted_at) SELECT 'morgan', 'rota', 'av', 'lead', 'grant', ${q(SEED_NAME)}, ${at} WHERE NOT EXISTS (SELECT 1 FROM team_members WHERE kind = 'rota' AND subject = 'morgan' AND team = 'av' AND revoked_at IS NULL);`,
		`INSERT INTO team_members (subject, kind, team, level, source, granted_by, granted_at) SELECT 'casey', 'rota', 'creative', 'member', 'grant', ${q(SEED_NAME)}, ${at} WHERE NOT EXISTS (SELECT 1 FROM team_members WHERE kind = 'rota' AND subject = 'casey' AND team = 'creative' AND revoked_at IS NULL);`,
		`INSERT INTO role_grants (subject, kind, role, granted_by, granted_at, name) SELECT 'editor.sam@example.com', 'email', 'editor', ${q(SEED_NAME)}, ${at}, 'Sam Editor' WHERE NOT EXISTS (SELECT 1 FROM role_grants WHERE kind = 'email' AND subject = 'editor.sam@example.com' AND role = 'editor' AND revoked_at IS NULL);`
	);
	// The worship band desk (docs/REFERENCE.md "Worship band rota"; hub setting `bandRota` is on above).
	// Sam and Jordan join the band with a skill each, and the next Sunday's Contemporary band service
	// gets two filled seats. The service comes from the Sheet mirror (the fixture sync owns it), so
	// when the mirror is still empty at seed time nothing is added here and the desk makes the
	// service itself when a leader opens it. Rows mirror the shapes in src/lib/server/band-rota.ts
	// (members, skills, services, slots); only that module writes them in src/.
	out.push(
		...[
			['Sam', 'acoustic', 'plays'],
			['Jordan', 'lead-vocal', 'leads'],
			['Pat', 'keys', 'plays']
		].flatMap(([who, pos, level]) => [
			`INSERT INTO band_members (rota, since, updated_at, updated_by) VALUES (${q(who)}, ${q(now.toISOString().slice(0, 10))}, ${at}, ${q(SEED_NAME)}) ON CONFLICT (rota) DO NOTHING;`,
			`INSERT INTO band_skills (rota, position_id, level, updated_at, updated_by) VALUES (${q(who)}, ${q(pos)}, ${q(level)}, ${at}, ${q(SEED_NAME)}) ON CONFLICT (rota, position_id) DO NOTHING;`
		]),
		`INSERT OR IGNORE INTO band_services (service_key, service_id, date, kind, name, needed, call_time, rehearsal_at, updated_at, updated_by) SELECT id || ':cont', id, date, 'cont', '', 1, '8:15', '', ${at}, ${q(SEED_NAME)} FROM services WHERE special = 0 AND date >= date('now') ORDER BY date LIMIT 1;`,
		...[
			['lead-vocal', 'Jordan'],
			['acoustic', 'Sam'],
			['keys', 'Pat']
		].map(
			([pos, who]) =>
				`INSERT OR IGNORE INTO band_slots (service_key, position_id, seat, person, version, updated_at, updated_by) SELECT service_key, ${q(pos)}, 1, ${q(who)}, 2, ${at}, ${q(SEED_NAME)} FROM band_services WHERE updated_by = ${q(SEED_NAME)} AND kind = 'cont' ORDER BY date LIMIT 1;`
		),
		// Step 6: one placeholder band sign-up, so the worship leaders' board has a card to draw.
		`INSERT INTO enquiries (created_at, name, contact, job, jobs, status, stage, ip_hash) SELECT ${at}, 'Riley Placeholder', 'riley@example.com', 'vocals', 'vocals,keys', 'new', 'new', 'seed' WHERE NOT EXISTS (SELECT 1 FROM enquiries WHERE contact = 'riley@example.com');`,
		// Step 4: one placeholder song on the seeded service, so Setlists has a row to draw.
		`INSERT INTO band_setlist (service_key, sort, title, song_key, bpm, updated_at, updated_by) SELECT service_key, 10, 'Placeholder Song', 'G', 72, ${at}, ${q(SEED_NAME)} FROM band_services WHERE updated_by = ${q(SEED_NAME)} AND kind = 'cont' AND NOT EXISTS (SELECT 1 FROM band_setlist WHERE title = 'Placeholder Song') ORDER BY date LIMIT 1;`
	);
	const YOUTH_TICKS = [
		'ycheck-location',
		'ycheck-after',
		'ycheck-identity',
		'ycheck-names',
		'ycheck-yes',
		'ycheck-music',
		'ycheck-13',
		'ycheck-tiktok',
		'ycheck-comments',
		'ycheck-dm'
	];
	[
		[
			'seed-youth-recap',
			1,
			'photo-dump',
			'both',
			'Youth night recap (placeholder)',
			'making',
			[],
			'asked'
		],
		[
			'seed-youth-poll',
			2,
			'other',
			'instagram',
			'Poll: pizza or games (placeholder)',
			'making',
			[],
			'sent-back'
		],
		[
			'seed-youth-trivia',
			3,
			'carousel',
			'tiktok',
			'Bible trivia (placeholder)',
			'ready',
			YOUTH_TICKS,
			'approved'
		],
		[
			'seed-youth-serve',
			0,
			'event',
			'both',
			'Serve day (placeholder)',
			'posted',
			YOUTH_TICKS,
			'approved'
		]
	].forEach(([id, plus, format, platform, title, state, ticks, how]) => {
		const posted = state === 'posted';
		const approved = how === 'approved';
		out.push(
			`INSERT INTO social_posts (id, account, week, day, format, platform, title, state, maker, caption, ticks, posted_at, posted_by, check_asked_at, check_asked_by, people_checked_at, people_checked_by, approved_at, approved_by, change_note, created_by, created_at, updated_by, updated_at) VALUES (${q(id)}, 'youth', ${q(wk)}, ${q(wd(plus))}, ${q(format)}, ${q(platform)}, ${q(title)}, ${q(state)}, 'Jordan', 'Placeholder caption for a youth post.', ${j(ticks)}, ${posted ? at : 'NULL'}, ${posted ? q('Pat') : 'NULL'}, ${how === 'asked' ? at : 'NULL'}, ${how === 'asked' ? q('Jordan') : 'NULL'}, ${approved ? at : 'NULL'}, ${approved ? q('Pat') : 'NULL'}, ${approved ? at : 'NULL'}, ${approved ? q('Pat') : 'NULL'}, ${how === 'sent-back' ? q('Placeholder note: shorten the first line.') : "''"}, 'Jordan', ${at}, 'Jordan', ${at}) ON CONFLICT (id) DO NOTHING;`
		);
	});

	// The youth OK-to-post list (migration 0124): three placeholder first names with fixed
	// references, one ended, and one picked on the card waiting for a check.
	[
		['Y-AAAA', 'Rowan', null],
		['Y-BBBB', 'Kai', null],
		['Y-CCCC', 'Avery', 'left']
	].forEach(([id, name, ended]) => {
		out.push(
			`INSERT INTO youth_ok (id, first_name, recorded_by, recorded_at, ended_by, ended_at, ended_reason) VALUES (${q(id)}, ${q(name)}, 'Pat', ${at}, ${ended ? q('Pat') : 'NULL'}, ${ended ? at : 'NULL'}, ${ended ? q(ended) : 'NULL'}) ON CONFLICT (id) DO NOTHING;`
		);
	});
	out.push(
		`INSERT INTO youth_ok_posts (post_id, ok_id, added_by, added_at) SELECT 'seed-youth-recap', 'Y-AAAA', 'Pat', ${at} WHERE NOT EXISTS (SELECT 1 FROM youth_ok_posts WHERE post_id = 'seed-youth-recap' AND ok_id = 'Y-AAAA' AND removed_at IS NULL);`
	);

	// The social look-back: the three months before this one (views per day typed by hand) and
	// three placeholder best posts for last month, one marked worth reposting. Month rows are
	// keyed by month and highlight ids are fixed, so a re-run adds nothing new.
	const monthsBack = (n) =>
		new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - n, 1)).toISOString().slice(0, 7);
	[
		[3, 140],
		[2, 175],
		[1, 210]
	].forEach(([back, perDay]) => {
		out.push(
			`INSERT INTO social_months (month, views_per_day, note, set_by, set_at) VALUES (${q(monthsBack(back))}, ${perDay}, 'Placeholder note.', ${q(SEED_NAME)}, ${at}) ON CONFLICT (month) DO NOTHING;`
		);
	});
	[
		['seed-highlight-1', 'Sermon clip (placeholder)', 'both', 9, 4800, 1],
		['seed-highlight-2', 'Sunday photos (placeholder)', 'instagram', 16, 2100, 0],
		['seed-highlight-3', 'Picnic invite (placeholder)', 'facebook', 21, 950, 0]
	].forEach(([id, title, platform, dayNo, views, repost]) => {
		out.push(
			`INSERT INTO social_highlights (id, month, title, platform, posted_on, views, note, repost, created_by, created_at) VALUES (${q(id)}, ${q(monthsBack(1))}, ${q(title)}, ${q(platform)}, ${q(`${monthsBack(1)}-${String(dayNo).padStart(2, '0')}`)}, ${views}, 'Placeholder note.', ${repost}, ${q(SEED_NAME)}, ${at}) ON CONFLICT (id) DO NOTHING;`
		);
	});
	// The sermon clip picker (this week): a placeholder sermon link and three marks with
	// placeholder hooks. One has the preacher's OK, one is already a post (an Idea).
	out.push(
		`INSERT INTO social_sermons (week, link, title, set_by, set_at) SELECT ${q(wk)}, 'https://www.youtube.com/watch?v=placeholder0', 'Sermon (placeholder)', ${q(SEED_NAME)}, ${at} WHERE NOT EXISTS (SELECT 1 FROM social_sermons WHERE set_by = ${q(SEED_NAME)});`
	);
	[
		['seed-clip-ok', 754, 790, 'Placeholder hook: a line worth sharing.', true, null],
		[
			'seed-clip-post',
			1320,
			1365,
			'Placeholder hook: the story that stays.',
			false,
			'seed-post-clip-two'
		],
		['seed-clip-plain', 2010, 2040, 'Placeholder hook: one for next week.', false, null]
	].forEach(([id, from, to, hook, ok, post]) => {
		out.push(
			`INSERT INTO social_clips (id, week, start_s, end_s, hook, created_by, created_at, ok_by, ok_at, post_id) VALUES (${q(id)}, ${q(wk)}, ${from}, ${to}, ${q(hook)}, ${q(SEED_NAME)}, ${at}, ${ok ? q('Pat') : 'NULL'}, ${ok ? at : 'NULL'}, ${post ? q(post) : 'NULL'}) ON CONFLICT (id) DO NOTHING;`
		);
	});
	out.push(
		`INSERT INTO social_posts (id, week, day, format, platform, title, state, caption, clip_id, created_by, created_at, updated_by, updated_at) VALUES ('seed-post-clip-two', ${q(wk)}, ${q(wd(5))}, 'clip', 'both', 'Placeholder hook: the story that stays.', 'idea', 'Placeholder hook: the story that stays.', 'seed-clip-post', ${q(SEED_NAME)}, ${at}, ${q(SEED_NAME)}, ${at}) ON CONFLICT (id) DO NOTHING;`
	);

	// Progress for the fixture volunteer: a lesson, a first quiz try, a path step, practice.
	const p = q(SEED_PERSON);
	out.push(
		`INSERT INTO course_progress (id, person, course, lesson_id, done_at) VALUES ('seed-progress-1', ${p}, ${q(COURSE)}, 'the-booth', ${at}) ON CONFLICT (id) DO NOTHING;`,
		`INSERT INTO course_attempts (id, person, course, score, passed, answers, at) VALUES ('seed-attempt-1', ${p}, ${q(COURSE)}, 50, 0, ${j({ 'first-step': 0, 'who-to-ask': 0 })}, ${at}) ON CONFLICT (id) DO NOTHING;`,
		`INSERT INTO training_progress (id, person, job, step_id, kind, note, done_at, done_by, sheet) VALUES ('seed-training-1', ${p}, 'sound', 'start-guide', 'guide', '', ${at}, ${p}, 'unchanged') ON CONFLICT (id) DO NOTHING;`,
		`INSERT INTO practice_results (person, drill, best, last, plays, first_pass_at, clean_at, last_at) VALUES (${p}, 'on-cue', 8, 6, 3, ${at}, NULL, ${at}) ON CONFLICT (person, drill) DO NOTHING;`,
		`INSERT INTO practice_results (person, drill, best, last, plays, first_pass_at, clean_at, last_at) VALUES (${p}, 'find-the-fault', 5, 5, 1, ${at}, NULL, ${at}) ON CONFLICT (person, drill) DO NOTHING;`,
		`INSERT INTO practice_weeks (person, week, rounds) VALUES (${p}, ${q(mondayOf(now))}, 4) ON CONFLICT (person, week) DO NOTHING;`
	);

	out.push(...featureSql(now));

	// Documents are kept by the Workers between requests (data-version-lib.mjs).
	return [...out, ...bumpSql('documents', 'wiki_pages')];
}

/**
 * Placeholder content for the features added on 2026-12-04 and 05 (docs/HUB-AUDIT-2026-12-05.md,
 * H3), so their pages are judged filled. Same rules as the rest: fixed ids, insert-only,
 * placeholder words, the fixture people Sam, Pat and Jordan.
 */
function featureSql(now) {
	const at = now.toISOString();
	const ago = (minutes) => new Date(now.getTime() - minutes * 60_000).toISOString();
	const by = { created_by: 'Pat', created_at: at, updated_by: 'Pat', updated_at: at };
	const out = [];

	// Two clips for the video review: library rows with no release (the file is a tiny
	// placeholder in local R2; the poster is a seeded picture).
	SEED_VIDEO_IDS.forEach((id, i) =>
		out.push(
			ins('media', {
				id,
				status: 'active',
				name: `Picnic recap, cut ${i + 1} (placeholder)`,
				alt: 'A placeholder clip with no picture in it.',
				caption: '',
				credit: '',
				mime: 'video/mp4',
				width: 1280,
				height: 720,
				sizes: [],
				bytes: placeholderMp4().length,
				focal_x: 0.5,
				focal_y: 0.5,
				release_on_file: 0,
				release_by: '',
				release_at: null,
				duration: 8,
				poster: 'seed-picture-hall',
				created_at: at,
				created_by: SEED_NAME,
				updated_at: at,
				updated_by: SEED_NAME
			})
		)
	);

	// Team chat: the AV room (a pinned note, a mention of Sam, a reply thread, two reactions),
	// the leaders' room, a room a leader made, and the thread on the picnic shoot. Message ids
	// are fixed and high so a re-run adds nothing and a hand-typed local message never collides.
	const room = (id, kind, title, extra = {}) =>
		out.push(
			ins('chat_rooms', {
				id,
				kind,
				subject_kind: null,
				subject_id: null,
				title,
				team: null,
				rev: 1,
				created_by: 'Pat',
				created_at: at,
				...extra
			})
		);
	room('team:av', 'team', 'AV', { team: 'av', created_by: '' });
	room('leaders', 'leaders', 'Leaders', { created_by: '' });
	room(SEED_ROOM, 'custom', 'Christmas planning (placeholder)', { team: 'av' });
	room('thread:shoot:seed-shoot-picnic', 'thread', 'shoot:seed-shoot-picnic', {
		subject_kind: 'shoot',
		subject_id: 'seed-shoot-picnic',
		created_by: ''
	});
	const M = 900_000;
	[
		[
			1,
			'team:av',
			'Pat',
			'Placeholder: doors open at nine this Sunday. Thank you all.',
			300,
			{ pinned_at: ago(290), pinned_by: 'Pat' }
		],
		[2, 'team:av', 'Jordan', 'Placeholder: I have the slides loaded and checked.', 240],
		[
			3,
			'team:av',
			'Pat',
			'@Sam could you check the pulpit microphone before the service? (placeholder)',
			180
		],
		[4, 'team:av', 'Sam', 'Placeholder: will do, I am in early.', 170, { reply_to: M + 3 }],
		[
			5,
			'team:av',
			'Jordan',
			'Placeholder: spare batteries are in the top drawer.',
			160,
			{ reply_to: M + 3 }
		],
		[
			6,
			'team:av',
			'Sam',
			'Placeholder: all checked, it sounds clean now.',
			45,
			{ edited_at: ago(40) }
		],
		[7, 'leaders', 'Pat', 'Placeholder: two new people start next month.', 200],
		[8, SEED_ROOM, 'Pat', 'Placeholder: who can help set up on the 23rd?', 120],
		[9, SEED_ROOM, 'Sam', 'Placeholder: I can do the afternoon.', 100],
		[10, SEED_ROOM, 'Jordan', 'Placeholder: I can bring the long cables.', 90],
		[11, 'thread:shoot:seed-shoot-picnic', 'Pat', 'Placeholder: I will bring the long lens.', 80],
		[12, 'thread:shoot:seed-shoot-picnic', 'Jordan', 'Placeholder: meet at the gate at twelve.', 70]
	].forEach(([n, room_id, author, body, mins, extra = {}]) =>
		out.push(
			ins(
				'chat_messages',
				{ id: M + n, room_id, author, body, reply_to: null, at: ago(mins), ...extra },
				has('chat_rooms', room_id)
			)
		)
	);
	const said = (n) => has('chat_messages', M + n).replace(`'${M + n}'`, String(M + n));
	out.push(
		ins(
			'chat_mentions',
			{ message_id: M + 3, person: 'Sam', room_id: 'team:av', at: ago(180) },
			said(3)
		),
		ins('chat_reactions', { message_id: M + 1, person: 'Sam', emoji: '👍', at: ago(280) }, said(1)),
		ins(
			'chat_reactions',
			{ message_id: M + 1, person: 'Jordan', emoji: '🙌', at: ago(270) },
			said(1)
		),
		ins('chat_reactions', { message_id: M + 6, person: 'Pat', emoji: '🎉', at: ago(30) }, said(6)),
		// Pat has read the AV room; Sam has not, so his list shows it as unread.
		ins(
			'chat_reads',
			{ room_id: 'team:av', person: 'Pat', last_id: M + 6, at },
			has('chat_rooms', 'team:av')
		)
	);

	// Chat build A2 in the planning room: four pictures (the mosaic), a PDF with words, a poll,
	// a link with its preview card, a voice message and a card for the picnic shoot.
	[
		[13, 'Pat', 'Placeholder: the stage from last year, for ideas.', 60],
		[14, 'Jordan', 'Placeholder: the running order so far.', 55],
		[15, 'Pat', 'Which rehearsal night suits you? (placeholder)', 50],
		[16, 'Sam', 'Placeholder: carols we could use https://example.com/carols', 40],
		[17, 'Jordan', '', 35],
		[18, 'Pat', 'Placeholder: photos at the picnic, who is in?', 30]
	].forEach(([n, author, body, mins]) =>
		out.push(
			ins(
				'chat_messages',
				{ id: M + n, room_id: SEED_ROOM, author, body, reply_to: null, at: ago(mins) },
				has('chat_rooms', SEED_ROOM)
			)
		)
	);
	const file = (id, n, position, row) =>
		out.push(
			ins(
				'chat_files',
				{
					id,
					room_id: SEED_ROOM,
					message_id: M + n,
					position,
					width: 0,
					height: 0,
					duration_ms: 0,
					r2_key: `chat/files/${id}`,
					created_at: ago(60),
					...row
				},
				said(n)
			)
		);
	SEED_CHAT_FILES.forEach((id, i) =>
		file(id, 13, i, {
			kind: 'picture',
			mime: 'image/png',
			name: `stage-${i + 1}.png`,
			bytes: 4096,
			width: SEED_MEDIA_WIDTH,
			height: SEED_MEDIA_HEIGHT,
			created_by: 'Pat'
		})
	);
	file(SEED_CHAT_PDF, 14, 0, {
		kind: 'document',
		mime: 'application/pdf',
		name: 'running-order.pdf',
		bytes: 182_000,
		created_by: 'Jordan'
	});
	file(SEED_CHAT_VOICE, 17, 0, {
		kind: 'voice',
		mime: 'audio/webm',
		name: 'voice.webm',
		bytes: 24_000,
		duration_ms: 14_000,
		created_by: 'Jordan'
	});
	out.push(
		ins(
			'chat_polls',
			{
				message_id: M + 15,
				room_id: SEED_ROOM,
				closes_at: new Date(now.getTime() + 2 * 86_400_000).toISOString(),
				hide_results: 0,
				suggest: 1,
				created_by: 'Pat',
				created_at: ago(50)
			},
			said(15)
		)
	);
	['Tuesday (placeholder)', 'Wednesday (placeholder)', 'Thursday (placeholder)'].forEach(
		(label, i) =>
			out.push(
				`INSERT INTO chat_poll_options (message_id, label, added_by, added_at) SELECT ${M + 15}, ${q(label)}, 'Pat', ${q(ago(50))} WHERE ${said(15)} AND NOT EXISTS (SELECT 1 FROM chat_poll_options WHERE message_id = ${M + 15} AND label = ${q(label)});`
			)
	);
	[
		['Sam', 0],
		['Jordan', 1],
		['Pat', 0]
	].forEach(([person, i]) =>
		out.push(
			`INSERT OR IGNORE INTO chat_poll_votes (message_id, option_id, person, at) SELECT ${M + 15}, o.id, ${q(person)}, ${q(ago(45))} FROM chat_poll_options o WHERE o.message_id = ${M + 15} ORDER BY o.id LIMIT 1 OFFSET ${i};`
		)
	);
	out.push(
		`INSERT INTO chat_previews (id, url, ok, site, title, description, thumb_key, thumb_mime, fetched_at) VALUES (${q(SEED_CHAT_PREVIEW)}, 'https://example.com/carols', 1, 'example.com', 'Carols for a candlelit service (placeholder)', 'Placeholder words: a short description of the page, as its own card says.', ${q('chat/previews/' + SEED_CHAT_PREVIEW)}, 'image/png', ${q(ago(40))}) ON CONFLICT (url) DO NOTHING;`,
		ins(
			'chat_message_previews',
			{ message_id: M + 16, kind: 'web', url: 'https://example.com/carols' },
			said(16)
		),
		ins(
			'chat_cards',
			{ message_id: M + 18, kind: 'shoot', subject_id: 'seed-shoot-picnic' },
			said(18)
		),
		ins(
			'chat_card_answers',
			{ message_id: M + 18, person: 'Jordan', answer: 'maybe', at: ago(25) },
			said(18)
		)
	);

	// Team to-dos: one for anyone, one each for Sam and Pat (Pat's date has passed), one done,
	// and two routines; the weekly one has made this week's to-do.
	const todo = (id, row) =>
		out.push(
			ins('todos', {
				id,
				note: '',
				kind: 'other',
				due: null,
				assignee: null,
				status: 'open',
				created_by: 'Pat',
				created_at: at,
				updated_at: at,
				...row
			})
		);
	out.push(
		ins('todo_routines', {
			id: 'seed-routine-batteries',
			title: 'Charge the camera batteries (placeholder)',
			note: 'Placeholder: all four, in the booth charger.',
			kind: 'gear',
			every: 'week',
			day: 0,
			assignee: null,
			created_by: 'Pat',
			created_at: at
		}),
		ins('todo_routines', {
			id: 'seed-routine-tidy',
			title: 'Tidy the booth shelves (placeholder)',
			note: '',
			kind: 'booth',
			every: 'month',
			day: 1,
			assignee: 'Sam',
			created_by: 'Pat',
			created_at: at
		})
	);
	todo('seed-todo-labels', {
		title: 'Relabel the stage box (placeholder)',
		note: 'Placeholder: labels are in the booth drawer.',
		kind: 'booth',
		due: day(now, 6)
	});
	todo('seed-todo-cable', {
		title: 'Replace the frayed cable (placeholder)',
		kind: 'gear',
		due: day(now, 2),
		assignee: 'Sam'
	});
	todo('seed-todo-guide', {
		title: 'Update the stream guide (placeholder)',
		kind: 'training',
		due: day(now, -3),
		assignee: 'Pat'
	});
	todo('seed-todo-photos', { title: 'Sort last month’s photos (placeholder)', kind: 'creative' });
	todo('seed-todo-done', {
		title: 'Test the spare microphone (placeholder)',
		kind: 'gear',
		due: day(now, -1),
		assignee: 'Sam',
		status: 'done',
		done_at: at,
		done_by: 'Sam'
	});
	todo('seed-todo-batteries', {
		title: 'Charge the camera batteries (placeholder)',
		note: 'Placeholder: all four, in the booth charger.',
		kind: 'gear',
		due: sundayAhead(now),
		routine_id: 'seed-routine-batteries',
		period_key: sundayAhead(now)
	});

	// Media requests: one in each stage of the board, from Sam and Jordan.
	[
		[
			'seed-request-flyer',
			'graphic',
			'Picnic flyer (placeholder)',
			'Sam',
			'new',
			null,
			'',
			{ due: day(now, 10) }
		],
		[
			'seed-request-slide',
			'slide',
			'Welcome slide for the new term (placeholder)',
			'Jordan',
			'accepted',
			'Pat',
			'',
			{ due: day(now, 5) }
		],
		[
			'seed-request-video',
			'video',
			'Short thank-you video (placeholder)',
			'Sam',
			'doing',
			'Pat',
			'',
			{ due: day(now, 14) }
		],
		[
			'seed-request-photos',
			'photos',
			'Photos of the harvest lunch (placeholder)',
			'Jordan',
			'delivered',
			'Pat',
			'Placeholder: they are in the gallery.',
			{ event_date: day(now, -6), event_time: '12:30', room: 'Hall' }
		],
		[
			'seed-request-av',
			'av',
			'Sound for the quiz night (placeholder)',
			'Sam',
			'declined',
			null,
			'Placeholder: the room has its own speaker.',
			{ event_date: day(now, 20), event_time: '19:00', room: 'Hall' }
		]
	].forEach(([id, kind, title, who, stage, assignee, answer, extra]) =>
		out.push(
			ins('media_requests', {
				id,
				kind,
				title,
				details: 'Placeholder details: what it is for and who will use it.',
				due: null,
				event_date: null,
				event_time: null,
				room: '',
				requester_key: who,
				requester_name: who,
				stage,
				assignee,
				answer,
				stage_changed_by: stage === 'new' ? null : 'Pat',
				stage_changed_at: stage === 'new' ? null : at,
				created_at: at,
				updated_at: at,
				...extra
			})
		)
	);

	// Galleries: one shared with the AV team and church staff (three released pictures), one
	// for the Creative team only.
	[
		[
			SEED_GALLERY,
			'Harvest lunch (placeholder)',
			'Placeholder note: free to use in the newsletter.',
			1,
			['av', 'creative'],
			['seed-picture-hall', 'seed-picture-stage', 'seed-picture-singers']
		],
		['5eed0000000a11e2', 'Autumn term (placeholder)', '', 0, ['creative'], ['seed-picture-stage']]
	].forEach(([id, title, note, share_staff, teams, pictures]) => {
		out.push(
			ins('galleries', {
				id,
				title,
				note,
				status: 'active',
				share_staff,
				teams,
				downloads: 3,
				created_at: at,
				created_by: 'Pat',
				updated_at: at,
				updated_by: 'Pat'
			})
		);
		pictures.forEach((media_id, position) =>
			out.push(
				ins(
					'gallery_items',
					{ gallery_id: id, media_id, position, added_at: at },
					has('galleries', id)
				)
			)
		);
	});

	// Brand kit: a placeholder logo file on the Files shelf, a logos list that points at it and
	// a templates list. Colours, fonts, examples and voice keep their code defaults.
	out.push(
		ins('brand_files', {
			id: SEED_BRAND_FILE,
			name: BRAND_LOGO_NAME,
			mime: 'image/png',
			bytes: brandLogoPng().length,
			file_key: `brand/${SEED_BRAND_FILE}/${BRAND_LOGO_NAME}`,
			status: 'active',
			created_at: at,
			created_by: 'Pat'
		}),
		...faithSeedSql(now),
		...documentSql(
			'brand-list',
			'brand-logos',
			'Logos',
			'',
			{
				items: [
					{
						id: 'seed-logo-main',
						name: 'Main logo (placeholder)',
						variant: 'light',
						file: SEED_BRAND_FILE,
						note: 'Placeholder: use on light backgrounds.'
					}
				]
			},
			now
		),
		...documentSql(
			'brand-list',
			'brand-templates',
			'Templates',
			'',
			{
				items: [
					{
						id: 'seed-template-slide',
						name: 'Announcement slide (placeholder)',
						link: 'https://example.com/template',
						note: 'Placeholder: copy it, then change the words.'
					}
				]
			},
			now
		)
	);

	// Sunday prep: the series running now (art done) and the next one (art in progress); needs
	// for the coming Sunday (one past its time, one due in two days, one in) and one further
	// out; loop slides that are live, ended and still to come.
	out.push(
		ins('prep_series', {
			id: 'seed-series-now',
			title: 'Light in the dark (placeholder)',
			first_sunday: sundayBack(now, 2),
			last_sunday: sundayAhead(now, 2),
			preachers: 'Pat, Jordan',
			art_due: day(now, -20),
			art_status: 'done',
			art_media: 'seed-picture-stage',
			art_no_people: 1,
			...by
		}),
		ins('prep_series', {
			id: 'seed-series-next',
			title: 'A new start (placeholder)',
			first_sunday: sundayAhead(now, 3),
			last_sunday: sundayAhead(now, 6),
			preachers: 'Pat',
			art_due: day(now, 9),
			art_status: 'in-progress',
			art_media: '',
			art_no_people: 0,
			...by
		})
	);
	[
		[
			'seed-need-slides',
			0,
			'Traditional',
			'Sermon slides (placeholder)',
			'Pat',
			day(now, -1),
			'waiting'
		],
		[
			'seed-need-notices',
			0,
			'',
			'Notices for the loop (placeholder)',
			'Church office',
			day(now, 2),
			'waiting'
		],
		[
			'seed-need-songs',
			0,
			'Contemporary',
			'Song list (placeholder)',
			'Worship leader',
			day(now, -2),
			'in'
		],
		[
			'seed-need-video',
			2,
			'Traditional',
			'Mission video (placeholder)',
			'Jordan',
			day(now, 11),
			'waiting'
		]
	].forEach(([id, weeks, service, what, from_who, due, status]) =>
		out.push(
			ins('prep_needs', {
				id,
				sunday: sundayAhead(now, weeks),
				service,
				what,
				from_who,
				due_at: `${due}T17:00`,
				status,
				...by
			})
		)
	);
	[
		[
			'seed-slide-welcome',
			'Welcome (placeholder)',
			'slide',
			'seed-picture-hall',
			day(now, -10),
			'',
			0,
			10
		],
		[
			'seed-slide-lunch',
			'Harvest lunch (placeholder)',
			'slide',
			'seed-picture-stage',
			day(now, -3),
			day(now, 8),
			1,
			12
		],
		[
			'seed-slide-count',
			'Starting soon (placeholder)',
			'countdown',
			'seed-picture-singers',
			day(now, -3),
			'',
			2,
			10
		],
		[
			'seed-slide-old',
			'Quiz night (placeholder)',
			'slide',
			'seed-picture-hall',
			day(now, -30),
			day(now, -2),
			3,
			10
		],
		[
			'seed-slide-later',
			'Carol service (placeholder)',
			'slide',
			'seed-picture-singers',
			day(now, 12),
			day(now, 21),
			4,
			10
		]
	].forEach(([id, title, kind, media, starts_on, ends_on, position, seconds]) =>
		out.push(
			ins('prep_slides', {
				id,
				title,
				kind,
				media,
				no_people: 1,
				starts_on,
				ends_on,
				position,
				seconds,
				...by
			})
		)
	);

	// More gear, so the inventory is judged as a list and not as two rows: two rooms, every
	// job, one item out of action and one with no job. Placeholder names, no real equipment.
	[
		['spk7n2', 'Front speakers (placeholder)', 'speaker', 'sound', 'Main Sanctuary', 'working'],
		['pc4m8x', 'Slides computer (placeholder)', 'computer', 'pp', 'Main Sanctuary', 'working'],
		['scr5h3', 'Side screen (placeholder)', 'screen', 'pp', 'Main Sanctuary', 'out'],
		['cam2w9', 'Centre camera (placeholder)', 'camera', 'cam', 'Main Sanctuary', 'working'],
		['swt6k4', 'Video switcher (placeholder)', 'switcher', 'cam', 'Main Sanctuary', 'working'],
		['str8b5', 'Stream box (placeholder)', 'stream', 'stream', 'Main Sanctuary', 'working'],
		['wsh3r7', 'Stage wash light (placeholder)', 'light', '', 'Main Sanctuary', 'working'],
		['dsk9q6', 'Small desk (placeholder)', 'desk', 'sound', 'Middle Sanctuary', 'working'],
		['hnd5t8', 'Handheld microphone (placeholder)', 'mic', 'sound', 'Middle Sanctuary', 'working'],
		['pht4c2', 'Team camera (placeholder)', 'camera', 'photo', 'Middle Sanctuary', 'working'],
		['vdt7j3', 'Video tripod (placeholder)', 'other', 'video', 'Middle Sanctuary', 'working']
	].forEach(([id, name, kind, job, room_name, state]) =>
		out.push(
			ins('gear', {
				id,
				name,
				kind,
				job,
				room: room_name,
				purpose: 'Placeholder purpose.',
				guides: '[]',
				state,
				notes: '',
				...by
			})
		)
	);

	// Gear upkeep: jobs that are fine, coming up, just past their date and well past it; one
	// has a history. Wishlist: four wishes with votes.
	[
		[
			'seedup01',
			'd3sk42',
			'',
			'Back up the desk scene (placeholder)',
			3,
			'months',
			'Sound',
			day(now, 60),
			day(now, -30)
		],
		[
			'seedup02',
			'm9c4k2',
			'',
			'Change the microphone batteries (placeholder)',
			2,
			'weeks',
			'Sound',
			day(now, 6),
			day(now, -8)
		],
		[
			'seedup03',
			'',
			'Main Sanctuary',
			'Dust the projector filter (placeholder)',
			6,
			'months',
			'Slides',
			day(now, -5),
			null
		],
		[
			'seedup04',
			'',
			'Booth',
			'Test the spare cables (placeholder)',
			12,
			'months',
			'Any',
			day(now, -40),
			null
		]
	].forEach(([id, gear_id, room_name, what, every_n, every_unit, role, next_due, last_done]) =>
		out.push(
			ins('gear_upkeep', {
				id,
				gear_id,
				room: room_name,
				what,
				every_n,
				every_unit,
				role,
				howto: 'Placeholder: a short note on how to do it.',
				guide: gear_id === 'd3sk42' ? 'seed-sound-basics' : '',
				last_done,
				last_done_by: last_done ? 'Sam' : '',
				next_due,
				...by
			})
		)
	);
	out.push(
		`INSERT INTO gear_upkeep_done (upkeep_id, done_on, person, note, created_at) SELECT 'seedup02', ${q(day(now, -8))}, 'Sam', 'Placeholder note.', ${q(at)} WHERE ${has('gear_upkeep', 'seedup02')} AND NOT EXISTS (SELECT 1 FROM gear_upkeep_done WHERE upkeep_id = 'seedup02');`
	);
	[
		[
			'seedwi01',
			'A second wireless microphone (placeholder)',
			'Placeholder: readers share one today.',
			'now',
			'asked',
			['Sam', 'Pat', 'Jordan']
		],
		[
			'seedwi02',
			'A taller camera tripod (placeholder)',
			'Placeholder: heads get in the shot.',
			'soon',
			'idea',
			['Sam', 'Jordan']
		],
		['seedwi03', 'A talkback lamp (placeholder)', 'Placeholder reason.', 'someday', 'idea', []],
		[
			'seedwi04',
			'A stage monitor (placeholder)',
			'Placeholder: the band asked for one.',
			'soon',
			'got',
			['Pat']
		]
	].forEach(([id, name, why, priority, status, votes]) => {
		out.push(ins('gear_wishes', { id, name, why, priority, link: '', status, ...by }));
		votes.forEach((person) =>
			out.push(
				ins('gear_wish_votes', { wish_id: id, person, created_at: at }, has('gear_wishes', id))
			)
		);
	});

	// Booth map (signal): two gear items and three labelled boxes, cables of three kinds, and a
	// plan with a planned box, a planned cable and two checks.
	const mapBy = { created_by: 'Pat', created_at: at, updated_by: 'Pat', updated_at: at };
	out.push(
		ins('gear_maps', {
			id: SEED_SIGNAL_MAP,
			name: 'Booth signal map (placeholder)',
			room: 'Main Sanctuary',
			width: 1200,
			height: 800,
			kind: 'signal',
			...mapBy
		}),
		ins(
			'gear_plans',
			{
				id: SEED_PLAN,
				map_id: SEED_SIGNAL_MAP,
				name: 'Add a recorder (placeholder)',
				stage: 'agreed',
				notes: 'Placeholder: record the desk mix for people who missed it.',
				sheet_url: '',
				...mapBy
			},
			has('gear_maps', SEED_SIGNAL_MAP)
		),
		ins(
			'gear_plan_checks',
			{
				id: 'seed-check-space',
				plan_id: SEED_PLAN,
				text: 'Measure the shelf (placeholder)',
				done_by: 'Pat',
				done_at: at,
				created_by: 'Pat',
				created_at: at
			},
			has('gear_plans', SEED_PLAN)
		),
		ins(
			'gear_plan_checks',
			{
				id: 'seed-check-cable',
				plan_id: SEED_PLAN,
				text: 'Find a spare cable (placeholder)',
				done_by: null,
				done_at: null,
				created_by: 'Pat',
				created_at: at
			},
			has('gear_plans', SEED_PLAN)
		)
	);
	const onSignal = has('gear_maps', SEED_SIGNAL_MAP);
	[
		['seedbox01', 'm9c4k2', '', 80, 100, 200, 80, 'installed', ''],
		['seedbox02', '', 'Stage box (placeholder)', 80, 320, 200, 80, 'installed', ''],
		['seedbox03', 'd3sk42', '', 460, 200, 220, 100, 'installed', ''],
		['seedbox04', '', 'Stream computer (placeholder)', 860, 100, 220, 80, 'installed', ''],
		['seedbox05', '', 'Speakers (placeholder)', 860, 320, 220, 80, 'installed', ''],
		['seedbox06', '', 'Recorder (placeholder)', 460, 480, 220, 80, 'planned', SEED_PLAN]
	].forEach(([id, gear_id, label, x, y, w, h, status, plan_id]) =>
		out.push(
			ins(
				'gear_map_boxes',
				{ id, map_id: SEED_SIGNAL_MAP, gear_id, label, x, y, w, h, status, plan_id },
				onSignal
			)
		)
	);
	[
		[
			'seedline01',
			'seedbox01',
			'seedbox02',
			'audio',
			'Channel 1',
			'installed',
			'',
			'Out',
			'In 1',
			'A1',
			'line',
			16
		],
		[
			'seedline02',
			'seedbox02',
			'seedbox03',
			'audio',
			'Multicore',
			'installed',
			'',
			'Out',
			'Inputs',
			'A2'
		],
		[
			'seedline03',
			'seedbox03',
			'seedbox05',
			'audio',
			'Main out',
			'installed',
			'',
			'Main L/R',
			'In',
			''
		],
		[
			'seedline04',
			'seedbox03',
			'seedbox04',
			'network',
			'Stream feed',
			'installed',
			'',
			'Card',
			'USB',
			'N1'
		],
		[
			'seedline05',
			'seedbox03',
			'seedbox06',
			'audio',
			'Record out',
			'planned',
			SEED_PLAN,
			'Aux 5',
			'In',
			''
		]
	].forEach(
		([
			id,
			from_box,
			to_box,
			kind,
			label,
			status,
			plan_id,
			from_port,
			to_port,
			tag,
			display,
			channels
		]) =>
			out.push(
				ins(
					'gear_map_lines',
					{
						id,
						map_id: SEED_SIGNAL_MAP,
						from_box,
						to_box,
						kind,
						label,
						status,
						plan_id,
						from_port,
						to_port,
						tag,
						display: display ?? 'line',
						channels: channels ?? 1
					},
					onSignal
				)
			)
	);

	// Device ports (Phase 3): the desk shows sockets on its map box and the lines above name them;
	// the mic has one output. Placeholder names only.
	[
		['m9c4k2', 'seedport01', 'Out', 'out', 'audio'],
		['d3sk42', 'seedport02', 'Inputs', 'in', 'audio'],
		['d3sk42', 'seedport03', 'Ch 1', 'in', 'audio'],
		['d3sk42', 'seedport04', 'Ch 2', 'in', 'audio'],
		['d3sk42', 'seedport05', 'Ch 3', 'in', 'audio'],
		['d3sk42', 'seedport06', 'Main L/R', 'out', 'audio'],
		['d3sk42', 'seedport07', 'Aux 5', 'out', 'audio'],
		['d3sk42', 'seedport08', 'Card', 'out', 'network']
	].forEach(([gear_id, id, name, dir, kind], sort) =>
		out.push(
			ins(
				'gear_ports',
				{
					id,
					gear_id,
					name,
					dir,
					kind,
					sort,
					created_by: 'Pat',
					created_at: at,
					updated_by: 'Pat',
					updated_at: at
				},
				has('gear', gear_id)
			)
		)
	);

	// Shot spots: a second map of the same room with two places to stand and one to keep
	// clear, and the picnic shoot picks the first spot.
	out.push(
		ins('gear_maps', {
			id: SEED_SHOTS_MAP,
			name: 'Where to stand (placeholder)',
			room: 'Main Sanctuary',
			width: 1200,
			height: 800,
			kind: 'shots',
			...mapBy
		})
	);
	const onShots = has('gear_maps', SEED_SHOTS_MAP);
	[
		[
			'seedspot01',
			'Balcony rail (placeholder)',
			100,
			80,
			280,
			100,
			'spot',
			'both',
			'70 to 200mm',
			'Even, from the windows on the left.',
			'Placeholder: wide view of the whole room.',
			['seed-picture-hall'],
			'sunday,christmas-eve'
		],
		[
			'seedspot02',
			'Centre aisle, back (placeholder)',
			460,
			600,
			280,
			100,
			'spot',
			'photo',
			'50mm',
			'Mixed; the stage is brighter.',
			'Placeholder: stay behind the last row.',
			['seed-picture-stage'],
			'sunday,baptism'
		],
		[
			'seedspot03',
			'Front pews (placeholder)',
			440,
			220,
			300,
			200,
			'keep-clear',
			'both',
			'',
			'',
			'Placeholder: never stand here during prayers.',
			[],
			''
		]
	].forEach(([id, label, x, y, w, h, type, job, lens, light, note, samples, tags]) =>
		out.push(
			ins(
				'gear_map_boxes',
				{
					id,
					map_id: SEED_SHOTS_MAP,
					gear_id: '',
					label,
					x,
					y,
					w,
					h,
					status: 'installed',
					plan_id: ''
				},
				onShots
			),
			ins(
				'shot_spots',
				{
					box_id: id,
					map_id: SEED_SHOTS_MAP,
					type,
					job,
					lens,
					light,
					note,
					samples,
					tags,
					updated_by: 'Pat',
					updated_at: at
				},
				onShots
			)
		)
	);
	out.push(
		ins(
			'shoot_spots',
			{
				id: 'seed-shoot-spot-1',
				shoot_id: 'seed-shoot-picnic',
				box_id: 'seedspot01',
				added_by: 'Pat',
				added_at: at
			},
			`${onShots} AND ${has('shoots', 'seed-shoot-picnic')}`
		)
	);

	// Field card ticks: Pat holds the photo spot on the picnic shoot and has ticked two lines.
	['p-before-battery', 'p-before-card'].forEach((item, i) =>
		out.push(
			ins(
				'field_card_ticks',
				{
					id: `seed-tick-${i + 1}`,
					person: 'Pat',
					shoot_id: 'seed-shoot-picnic',
					job: 'photo',
					item,
					ticked_at: at
				},
				has('shoots', 'seed-shoot-picnic')
			)
		)
	);

	// Video review: one review with two versions (the first sent back with timed comments, one
	// resolved; the second waiting, with a comment and a reply) and one already approved.
	const review = (id, title, note) =>
		out.push(
			ins('video_reviews', {
				id,
				title,
				note,
				created_by: 'Jordan',
				created_at: at,
				updated_at: at
			})
		);
	const version = (id, review_id, n, media_id, note, decision) =>
		out.push(
			ins(
				'video_versions',
				{
					id,
					review_id,
					n,
					media_id,
					note,
					created_by: 'Jordan',
					created_at: ago(decision === 'pending' ? 60 : 600),
					decision,
					decided_by: decision === 'pending' ? null : 'Pat',
					decided_at: decision === 'pending' ? null : ago(300)
				},
				has('video_reviews', review_id)
			)
		);
	const comment = (id, version_id, author, at_ms, end_ms, body, extra = {}) =>
		out.push(
			ins(
				'video_comments',
				{
					id,
					version_id,
					parent_id: null,
					author,
					author_first: author,
					at_ms,
					end_ms,
					body,
					created_at: at,
					...extra
				},
				has('video_versions', version_id)
			)
		);
	review(
		SEED_REVIEW,
		'Picnic recap (placeholder)',
		'Placeholder note: for the Sunday loop and the socials.'
	);
	version(
		'vv5eed00000001',
		SEED_REVIEW,
		1,
		'seed-video-cut-1',
		'Placeholder: first cut.',
		'changes'
	);
	version(
		'vv5eed00000002',
		SEED_REVIEW,
		2,
		'seed-video-cut-2',
		'Placeholder: shorter start, quieter music.',
		'pending'
	);
	comment(
		'rc5eed00000001',
		'vv5eed00000001',
		'Pat',
		1000,
		null,
		'Placeholder: start on the wide shot.',
		{ resolved_at: at, resolved_by: 'Jordan' }
	);
	comment(
		'rc5eed00000002',
		'vv5eed00000001',
		'Pat',
		4500,
		6000,
		'Placeholder: the music is too loud here.'
	);
	comment(
		'rc5eed00000003',
		'vv5eed00000002',
		'Pat',
		3000,
		null,
		'Placeholder: could the title stay a second longer?'
	);
	comment(
		'rc5eed00000004',
		'vv5eed00000002',
		'Jordan',
		3000,
		null,
		'Placeholder: yes, I will hold it.',
		{ parent_id: 'rc5eed00000003' }
	);
	comment(
		'rc5eed00000005',
		'vv5eed00000002',
		'Pat',
		null,
		null,
		'Placeholder: much better overall.'
	);
	review('rv5eed00000002', 'Welcome clip (placeholder)', '');
	version('vv5eed00000003', 'rv5eed00000002', 1, 'seed-video-cut-1', '', 'approved');

	// Licensing: three invented songs (one covered, one not, one unchecked), the last two
	// Sundays' uses and two licences, one renewing soon.
	[
		['seedsng2', 'Morning Light (placeholder)', 'A. Writer', 'yes'],
		['seedsng3', 'Quiet River (placeholder)', 'B. Writer and C. Writer', 'unchecked'],
		['seedsng4', 'Open Door (placeholder)', '', 'no']
	].forEach(([id, title, writers, covered]) =>
		out.push(
			ins('songs', {
				id,
				title,
				title_key: titleKey(title),
				writers,
				ccli_number: '',
				covered,
				created_at: at,
				created_by: 'Pat',
				updated_at: at,
				updated_by: 'Pat'
			})
		)
	);
	[
		['seeduse2', 'seedsng2', 1, 'Traditional', 1, 1, 'leader'],
		['seeduse3', 'seedsng3', 1, 'Contemporary', 1, 0, 'leader'],
		['seeduse4', 'seedsng2', 2, 'Contemporary', 1, 1, 'order'],
		['seeduse5', 'seedsng4', 2, 'Traditional', 0, 0, 'leader']
	].forEach(([id, song_id, back, service, streamed, recorded, source]) =>
		out.push(
			ins(
				'song_uses',
				{
					id,
					song_id,
					service_date: sundayBack(now, back),
					service,
					streamed,
					recorded,
					source,
					created_at: at,
					created_by: 'Pat',
					updated_at: at,
					updated_by: 'Pat'
				},
				has('songs', song_id)
			)
		)
	);
	out.push(
		ins('licences', {
			id: 'seedlic2',
			name: 'Streaming licence (placeholder)',
			covers: 'Placeholder: songs in the live stream.',
			renews_on: day(now, 40),
			kept_by: 'Church office',
			link: 'https://example.com/licence',
			created_at: at,
			created_by: 'Pat',
			updated_at: at,
			updated_by: 'Pat'
		}),
		ins('licences', {
			id: 'seedlic3',
			name: 'Copying licence (placeholder)',
			covers: 'Placeholder: words on the screens.',
			renews_on: day(now, 220),
			kept_by: 'Church office',
			link: '',
			created_at: at,
			created_by: 'Pat',
			updated_at: at,
			updated_by: 'Pat'
		})
	);

	// Safeguarding training dates: Sam's is valid, Pat's runs out within 60 days, Jordan's has
	// run out. (Serving milestones are worked out from the Sheet mirror, so the seed cannot
	// add one: fixtures/snapshot.json would need a longer past.)
	out.push(
		ins('safeguarding_trainings', {
			id: 'seed-safeguarding-basics',
			name: 'Safeguarding basics (placeholder)',
			created_by: 'Pat',
			created_at: at
		})
	);
	[
		['Sam', -200, 530],
		['Pat', -700, 30],
		['Jordan', -750, -20]
	].forEach(([person, done, expires]) =>
		out.push(
			ins(
				'safeguarding_dates',
				{
					id: `seed-safeguarding-${person.toLowerCase()}`,
					person,
					training_id: 'seed-safeguarding-basics',
					done_on: day(now, done),
					expires_on: day(now, expires),
					created_by: 'Pat',
					created_at: at
				},
				has('safeguarding_trainings', 'seed-safeguarding-basics')
			)
		)
	);

	// Assigned learning: Sam has a course (date ahead), a guide (date passed) and a job path;
	// Jordan has the course.
	[
		[
			'seed-assigned-1',
			'course',
			COURSE,
			'Your first Sunday',
			'Sam',
			'Placeholder note: before your first Sunday on sound.',
			day(now, 10)
		],
		['seed-assigned-2', 'guide', 'seed-sound-basics', 'Sound desk basics', 'Sam', '', day(now, -2)],
		['seed-assigned-3', 'path', 'sound', 'Sound', 'Sam', '', ''],
		['seed-assigned-4', 'course', COURSE, 'Your first Sunday', 'Jordan', '', day(now, 10)]
	].forEach(([id, kind, ref, title, person, note, due_on]) =>
		out.push(
			ins('learning_assigned', {
				id,
				batch: 'seed-batch-1',
				kind,
				ref,
				title,
				person,
				by_person: 'Pat',
				note,
				due_on,
				created_at: at
			})
		)
	);

	// Stream report: typed numbers for the last three Sundays on two platforms. The rows are
	// keyed by date, so they go in as one statement, and only while the seed has added none: a
	// run in a later week does not add another Sunday.
	const stream = [1, 2, 3].flatMap((back) =>
		[
			['youtube', 46 - back * 4, 180 - back * 10, 260 - back * 12, 1400 + back * 60],
			['facebook', 12 + back, 60 + back * 5, null, null]
		].map(
			(numbers) =>
				`(${[sundayBack(now, back), 'Traditional', ...numbers, 'manual', at, SEED_NAME]
					.map(sqlv)
					.join(', ')})`
		)
	);
	out.push(
		`INSERT OR IGNORE INTO stream_stats (date, service, platform, peak_viewers, views_24h, views_7d, avg_watch_seconds, source, updated_at, updated_by) SELECT * FROM (VALUES ${stream.join(', ')}) WHERE NOT EXISTS (SELECT 1 FROM stream_stats WHERE updated_by = ${q(SEED_NAME)});`
	);

	return out;
}
