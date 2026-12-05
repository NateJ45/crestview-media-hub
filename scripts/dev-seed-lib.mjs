// The pure part of scripts/dev-seed.mjs: placeholder rows for the LOCAL database, as SQL text.
// Placeholder names only (Sam, Pat, Jordan), no real content. Every statement is insert-only
// with a fixed id or slug and ON CONFLICT DO NOTHING (revisions are guarded too), so a re-run
// adds nothing and a row a person has edited is never touched.
import { deflateSync } from 'node:zlib';
import { bumpSql } from './data-version-lib.mjs';

export const SEED_NAME = 'Dev seed';
/** The fixture volunteer (fixtures/snapshot.json) whose progress is seeded. */
export const SEED_PERSON = 'Sam';
export const SEED_MEDIA_IDS = ['seed-picture-hall', 'seed-picture-booth'];
export const SEED_MEDIA_WIDTH = 640;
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
		['seed-picture-booth', 'Booth (placeholder)', 'A second plain panel, not yet released.', 0]
	].forEach(([id, name, alt, released]) => {
		out.push(
			`INSERT INTO media (id, status, name, alt, caption, credit, mime, width, height, sizes, bytes, focal_x, focal_y, release_on_file, release_by, release_at, created_at, created_by, updated_at, updated_by) VALUES (${q(id)}, 'active', ${q(name)}, ${q(alt)}, '', '', 'image/png', ${SEED_MEDIA_WIDTH}, ${SEED_MEDIA_HEIGHT}, ${j([SEED_MEDIA_WIDTH])}, 0, 0.5, 0.5, ${released}, ${q(released ? 'Pat' : '')}, ${released ? at : 'NULL'}, ${at}, ${q(SEED_NAME)}, ${at}, ${q(SEED_NAME)}) ON CONFLICT (id) DO NOTHING;`,
			`INSERT INTO media_revisions (media_id, action, data, edited_by, edited_at) SELECT ${q(id)}, 'create', ${j({ name, alt, caption: '', credit: '' })}, ${q(SEED_NAME)}, ${at} WHERE EXISTS (SELECT 1 FROM media WHERE id = ${q(id)}) AND NOT EXISTS (SELECT 1 FROM media_revisions WHERE media_id = ${q(id)});`
		);
	});

	// Gear and a fault.
	out.push(
		`INSERT INTO gear (id, name, kind, job, room, purpose, guides, state, notes, created_by, created_at, updated_by, updated_at) VALUES ('d3sk42', 'Main desk (placeholder)', 'desk', 'sound', 'Main Sanctuary', 'Placeholder purpose: mixes the room.', ${j(['seed-sound-basics'])}, 'working', '', ${q(SEED_NAME)}, ${at}, ${q(SEED_NAME)}, ${at}) ON CONFLICT (id) DO NOTHING;`,
		`INSERT INTO gear (id, name, kind, job, room, purpose, guides, state, notes, created_by, created_at, updated_by, updated_at) VALUES ('m9c4k2', 'Pulpit microphone (placeholder)', 'mic', 'sound', 'Main Sanctuary', 'Placeholder purpose.', '[]', 'watch', '', ${q(SEED_NAME)}, ${at}, ${q(SEED_NAME)}, ${at}) ON CONFLICT (id) DO NOTHING;`,
		`INSERT INTO faults (id, gear_id, card, step, what, happened_at, service, stopping, person, state, created_at, updated_at, updated_by) VALUES ('seed-fault-mic', 'm9c4k2', '', NULL, 'Placeholder fault: crackles when moved.', ${at}, 'Traditional', 0, ${q(SEED_PERSON)}, 'new', ${at}, ${at}, ${q(SEED_NAME)}) ON CONFLICT (id) DO NOTHING;`
	);

	// Shoots: one open with Pat claimed, one open and free.
	out.push(
		`INSERT INTO shoots (id, date, start, end_time, title, place, kind, needs, brief, status, created_by, created_at, updated_at) VALUES ('seed-shoot-picnic', ${q(day(now, 12))}, '12:30', '14:00', 'Church picnic (placeholder)', 'The park', 'both', 2, 'Placeholder brief: candid shots and a short clip.', 'open', ${q(SEED_NAME)}, ${at}, ${at}) ON CONFLICT (id) DO NOTHING;`,
		`INSERT INTO shoots (id, date, start, end_time, title, place, kind, needs, brief, status, created_by, created_at, updated_at) VALUES ('seed-shoot-band', ${q(day(now, 19))}, '18:00', '19:30', 'Band rehearsal (placeholder)', 'Main Sanctuary', 'photo', 1, 'Placeholder brief.', 'open', ${q(SEED_NAME)}, ${at}, ${at}) ON CONFLICT (id) DO NOTHING;`,
		`INSERT INTO shoot_claims (shoot_id, person, job, claimed_at) SELECT 'seed-shoot-picnic', 'Pat', 'photo', ${at} WHERE NOT EXISTS (SELECT 1 FROM shoot_claims WHERE shoot_id = 'seed-shoot-picnic' AND person = 'Pat');`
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
			{ youthAccount: true, teamFocus: true, teamChat: true },
			now
		),
		`INSERT INTO role_grants (subject, kind, role, granted_by, granted_at, name) SELECT 'jordan@example.com', 'email', 'youthCreator', ${q(SEED_NAME)}, ${at}, 'Jordan' WHERE NOT EXISTS (SELECT 1 FROM role_grants WHERE kind = 'email' AND subject = 'jordan@example.com' AND role = 'youthCreator' AND revoked_at IS NULL);`,
		`INSERT INTO role_grants (subject, kind, role, granted_by, granted_at, name) SELECT 'pat@example.com', 'email', 'youthApprover', ${q(SEED_NAME)}, ${at}, 'Pat' WHERE NOT EXISTS (SELECT 1 FROM role_grants WHERE kind = 'email' AND subject = 'pat@example.com' AND role = 'youthApprover' AND revoked_at IS NULL);`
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

	// Documents are kept by the Workers between requests (data-version-lib.mjs).
	return [...out, ...bumpSql('documents')];
}
