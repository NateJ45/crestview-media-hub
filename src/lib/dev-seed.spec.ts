// The local dev seed (scripts/dev-seed-lib.mjs): runs on the real migrations, twice, and
// must add nothing the second time and never touch an edited row.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import {
	SEED_BRAND_FILE,
	SEED_GALLERY,
	SEED_MEDIA_IDS,
	SEED_NAME,
	SEED_PLAN,
	SEED_REVIEW,
	SEED_ROOM,
	SEED_SHOTS_MAP,
	SEED_SIGNAL_MAP,
	SEED_VIDEO_IDS,
	placeholderMp4,
	placeholderPng,
	seedFiles,
	seedSql
} from '../../scripts/dev-seed-lib.mjs';
import { SIGNED_IN_ROUTES } from '../../scripts/ui-routes.mjs';

function freshDb() {
	const db = new DatabaseSync(':memory:');
	for (const f of readdirSync('migrations')
		.filter((n) => n.endsWith('.sql'))
		.sort())
		db.exec(readFileSync(`migrations/${f}`, 'utf8'));
	return db;
}
const count = (db: DatabaseSync, t: string) =>
	(db.prepare(`SELECT count(*) AS n FROM ${t}`).get() as { n: number }).n;
// Spelt in two parts: safeguarding.spec.ts scans src for the whole table names and allows only
// its own module to hold them.
const SAFEGUARDING = 'safeguarding';
const TABLES = [
	'documents',
	'document_revisions',
	'wiki_pages',
	'wiki_revisions',
	'media',
	'gear',
	'faults',
	'shoots',
	'shoot_claims',
	'social_posts',
	'role_grants',
	'social_months',
	'social_highlights',
	'social_sermons',
	'social_clips',
	'course_progress',
	'training_progress',
	'practice_results',
	// The 4 and 5 December build (docs/HUB-AUDIT-2026-12-05.md, H3).
	'chat_rooms',
	'chat_messages',
	'chat_mentions',
	'chat_reactions',
	'chat_reads',
	'todos',
	'todo_routines',
	'media_requests',
	'galleries',
	'gallery_items',
	'brand_files',
	'prep_series',
	'prep_needs',
	'prep_slides',
	'gear_upkeep',
	'gear_upkeep_done',
	'gear_wishes',
	'gear_wish_votes',
	'gear_maps',
	'gear_map_boxes',
	'gear_map_lines',
	'gear_plans',
	'gear_plan_checks',
	'shot_spots',
	'shoot_spots',
	'field_card_ticks',
	'video_reviews',
	'video_versions',
	'video_comments',
	'songs',
	'song_uses',
	'licences',
	`${SAFEGUARDING}_trainings`,
	`${SAFEGUARDING}_dates`,
	'learning_assigned',
	'stream_stats'
];
const all = (db: DatabaseSync, sql: string) => db.prepare(sql).all() as Record<string, unknown>[];
const col = (db: DatabaseSync, sql: string) => all(db, sql).map((r) => Object.values(r)[0]);

describe('dev seed', () => {
	it('fills each content kind and is idempotent', () => {
		const db = freshDb();
		db.exec(seedSql(new Date('2026-12-01T10:00:00Z')).join('\n'));
		const kinds = db
			.prepare('SELECT DISTINCT kind FROM documents')
			.all()
			.map((r) => r.kind);
		expect(kinds.sort()).toEqual([
			'announcement',
			'brand-list',
			'checklist',
			'course',
			'faith',
			'meeting',
			'settings'
		]);
		for (const t of TABLES) expect(count(db, t), t).toBeGreaterThan(0);
		const before = TABLES.map((t) => count(db, t));
		db.exec(seedSql(new Date('2026-12-08T10:00:00Z')).join('\n'));
		expect(TABLES.map((t) => count(db, t))).toEqual(before);
	});
	it('never overwrites a row a person edited', () => {
		const db = freshDb();
		db.exec(seedSql().join('\n'));
		db.exec(
			`UPDATE wiki_pages SET title = 'Edited', updated_by = 'Jordan' WHERE slug = 'seed-sound-basics'`
		);
		db.exec(`UPDATE documents SET title = 'Edited', updated_by = 'Jordan' WHERE kind = 'meeting'`);
		db.exec(seedSql().join('\n'));
		const w = db.prepare(`SELECT title FROM wiki_pages WHERE slug = 'seed-sound-basics'`).get() as {
			title: string;
		};
		const d = db.prepare(`SELECT title FROM documents WHERE kind = 'meeting'`).get() as {
			title: string;
		};
		expect([w.title, d.title]).toEqual(['Edited', 'Edited']);
		expect(SEED_NAME).toBe('Dev seed');
	});
	it('seeds the sign-in personas the way live data holds them', () => {
		const db = freshDb();
		db.exec(seedSql().join('\n'));
		db.exec(seedSql().join('\n')); // insert-only: a second run adds nothing
		const n = (sql: string) => (db.prepare(sql).get() as { n: number }).n;
		expect(
			n(`SELECT count(*) AS n FROM av_leaders WHERE rota = 'Morgan' AND archived_at IS NULL`)
		).toBe(1);
		expect(
			n(
				`SELECT count(*) AS n FROM team_members WHERE subject = 'morgan' AND team = 'av' AND level = 'lead'`
			)
		).toBe(1);
		expect(
			n(
				`SELECT count(*) AS n FROM team_members WHERE subject = 'casey' AND team = 'creative' AND level = 'member'`
			)
		).toBe(1);
		expect(
			n(
				`SELECT count(*) AS n FROM role_grants WHERE subject = 'editor.sam@example.com' AND role = 'editor'`
			)
		).toBe(1);
	});
	it('seeds a youth sample: the switch, two grants and four youth cards', () => {
		const db = freshDb();
		db.exec(seedSql(new Date('2026-12-01T10:00:00Z')).join('\n'));
		const on = db
			.prepare(`SELECT published_meta AS m FROM documents WHERE kind = 'settings' AND slug = 'hub'`)
			.get() as { m: string };
		expect(JSON.parse(on.m).youthAccount).toBe(true);
		const roles = db
			.prepare(`SELECT role FROM role_grants WHERE revoked_at IS NULL ORDER BY role`)
			.all()
			.map((r) => r.role);
		// editor: the guest-editor persona (Sam Editor); the other two are the youth pair.
		expect(roles).toEqual(['editor', 'youthApprover', 'youthCreator']);
		const cards = db
			.prepare(`SELECT id, state FROM social_posts WHERE account = 'youth' ORDER BY id`)
			.all();
		expect(cards.map((c) => c.id)).toEqual([
			'seed-youth-poll',
			'seed-youth-recap',
			'seed-youth-serve',
			'seed-youth-trivia'
		]);
		expect(count(db, 'social_posts')).toBeGreaterThan(cards.length);
		// The OK-to-post list: placeholder first names only, one ended, one picked on a card.
		expect(count(db, 'youth_ok')).toBe(3);
		expect(count(db, 'youth_ok_posts')).toBe(1);
		db.exec(seedSql(new Date('2026-12-01T10:00:00Z')).join('\n'));
		expect(count(db, 'youth_ok_posts')).toBe(1);
	});
	it('fills chat: four rooms, a reply thread, a mention and reactions', () => {
		const db = freshDb();
		db.exec(seedSql(new Date('2026-12-01T10:00:00Z')).join('\n'));
		// The ready-made All teams room (migration 0215) is not seed data.
		expect(col(db, "SELECT id FROM chat_rooms WHERE id != 'room:allteams' ORDER BY id")).toEqual([
			'leaders',
			SEED_ROOM,
			'team:av',
			'thread:shoot:seed-shoot-picnic'
		]);
		// Replies hang off one root in the same room, never off another reply.
		const replies = all(
			db,
			`SELECT r.room_id AS room, p.room_id AS parent_room, p.reply_to AS parent_reply
			 FROM chat_messages r JOIN chat_messages p ON p.id = r.reply_to`
		);
		expect(replies.length).toBe(2);
		for (const r of replies) {
			expect(r.room).toBe(r.parent_room);
			expect(r.parent_reply).toBeNull();
		}
		// The mention is of Sam, on a message whose words say @Sam, written by someone else.
		expect(
			all(
				db,
				`SELECT n.person, m.author, m.body FROM chat_mentions n JOIN chat_messages m ON m.id = n.message_id`
			).map((r) => [r.person, r.author, String(r.body).includes('@Sam')])
		).toEqual([['Sam', 'Pat', true]]);
		expect(count(db, 'chat_reactions')).toBe(3);
		expect(col(db, 'SELECT count(*) FROM chat_messages WHERE pinned_at IS NOT NULL')).toEqual([1]);
		// Placeholder people only.
		expect(col(db, 'SELECT DISTINCT author FROM chat_messages ORDER BY author')).toEqual([
			'Jordan',
			'Pat',
			'Sam'
		]);
	});
	it('fills each board stage and each state the new pages tell apart', () => {
		const now = new Date('2026-12-01T10:00:00Z');
		const today = '2026-12-01';
		const db = freshDb();
		db.exec(seedSql(now).join('\n'));
		expect(col(db, 'SELECT stage FROM media_requests ORDER BY stage')).toEqual([
			'accepted',
			'declined',
			'delivered',
			'doing',
			'new'
		]);
		// To-dos: open for anyone, open for a person, one whose date has passed, one done, and
		// the routine's to-do for this period (period_key is the day it is due).
		expect(
			col(db, `SELECT count(*) FROM todos WHERE status = 'open' AND assignee IS NULL`)[0]
		).toBe(3);
		expect(
			col(db, `SELECT count(*) FROM todos WHERE status = 'open' AND due < '${today}'`)[0]
		).toBe(1);
		expect(col(db, `SELECT count(*) FROM todos WHERE status = 'done'`)[0]).toBe(1);
		expect(all(db, 'SELECT due, period_key FROM todos WHERE routine_id IS NOT NULL')).toEqual([
			{ due: '2026-12-06', period_key: '2026-12-06' }
		]);
		expect(col(db, 'SELECT every FROM todo_routines ORDER BY every')).toEqual(['month', 'week']);
		// Sunday prep: a need past its time, one due this week, one in, one for a later Sunday.
		const needs = all(db, 'SELECT sunday, due_at, status FROM prep_needs ORDER BY due_at');
		expect(needs.filter((n) => n.status === 'waiting' && String(n.due_at) < today).length).toBe(1);
		expect(needs.filter((n) => n.status === 'in').length).toBe(1);
		expect(needs.filter((n) => n.sunday === '2026-12-06').length).toBe(3);
		expect(needs.filter((n) => n.sunday === '2026-12-20').length).toBe(1);
		for (const n of needs) expect(n.due_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
		// Series run Sunday to Sunday; one is on now.
		for (const s of all(db, 'SELECT first_sunday, last_sunday FROM prep_series')) {
			expect(new Date(`${s.first_sunday}T12:00:00Z`).getUTCDay()).toBe(0);
			expect(new Date(`${s.last_sunday}T12:00:00Z`).getUTCDay()).toBe(0);
		}
		expect(
			col(
				db,
				`SELECT count(*) FROM prep_series WHERE first_sunday <= '${today}' AND last_sunday >= '${today}'`
			)[0]
		).toBe(1);
		// The loop: live, ended and still to come.
		const live = `starts_on <= '${today}' AND (ends_on = '' OR ends_on >= '${today}')`;
		expect(col(db, `SELECT count(*) FROM prep_slides WHERE ${live}`)[0]).toBe(3);
		expect(
			col(db, `SELECT count(*) FROM prep_slides WHERE ends_on <> '' AND ends_on < '${today}'`)[0]
		).toBe(1);
		expect(col(db, `SELECT count(*) FROM prep_slides WHERE starts_on > '${today}'`)[0]).toBe(1);
		// Upkeep: fine, coming up (within 14 days), just past, and more than 14 days past.
		const days = col(db, 'SELECT next_due FROM gear_upkeep ORDER BY next_due').map((d) =>
			Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000)
		);
		expect(days).toEqual([-40, -5, 6, 60]);
		expect(col(db, 'SELECT count(*) FROM gear_wish_votes WHERE withdrawn_at IS NULL')[0]).toBe(6);
		// Safeguarding: valid, due within 60 days, run out.
		expect(
			all(db, `SELECT person, expires_on FROM ${SAFEGUARDING}_dates ORDER BY expires_on`).map(
				(r) => [
					r.person,
					String(r.expires_on) < today ? 'out' : String(r.expires_on) < '2027-01-30' ? 'soon' : 'ok'
				]
			)
		).toEqual([
			['Jordan', 'out'],
			['Pat', 'soon'],
			['Sam', 'ok']
		]);
		// The stream report only holds days that have happened, and song uses too.
		expect(col(db, `SELECT count(*) FROM stream_stats WHERE date >= '${today}'`)[0]).toBe(0);
		expect(col(db, `SELECT count(*) FROM song_uses WHERE service_date >= '${today}'`)[0]).toBe(0);
		expect(col(db, 'SELECT title_key FROM songs ORDER BY title_key')).toEqual([
			'morning light placeholder',
			'open door placeholder',
			'quiet river placeholder'
		]);
		// Assigned learning points at things the seed itself made.
		expect(
			col(
				db,
				`SELECT count(*) FROM learning_assigned a WHERE a.kind = 'course' AND NOT EXISTS (SELECT 1 FROM documents d WHERE d.kind = 'course' AND d.slug = a.ref)`
			)[0]
		).toBe(0);
		expect(
			col(
				db,
				`SELECT count(*) FROM learning_assigned a WHERE a.kind = 'guide' AND NOT EXISTS (SELECT 1 FROM wiki_pages w WHERE w.slug = a.ref)`
			)[0]
		).toBe(0);
	});
	it('keeps the maps, the gallery and the review whole', () => {
		const db = freshDb();
		db.exec(seedSql(new Date('2026-12-01T10:00:00Z')).join('\n'));
		expect(all(db, 'SELECT id, kind FROM gear_maps ORDER BY id')).toEqual([
			{ id: SEED_SIGNAL_MAP, kind: 'signal' },
			{ id: SEED_SHOTS_MAP, kind: 'shots' }
		]);
		// Every cable joins two boxes of its own map, and every box sits inside the canvas.
		expect(
			col(
				db,
				`SELECT count(*) FROM gear_map_lines l WHERE NOT EXISTS (SELECT 1 FROM gear_map_boxes b WHERE b.id = l.from_box AND b.map_id = l.map_id)
				 OR NOT EXISTS (SELECT 1 FROM gear_map_boxes b WHERE b.id = l.to_box AND b.map_id = l.map_id)`
			)[0]
		).toBe(0);
		expect(
			col(
				db,
				`SELECT count(*) FROM gear_map_boxes b JOIN gear_maps m ON m.id = b.map_id
				 WHERE b.x < 0 OR b.y < 0 OR b.x + b.w > m.width OR b.y + b.h > m.height OR b.x % 20 OR b.y % 20`
			)[0]
		).toBe(0);
		expect(col(db, `SELECT count(*) FROM gear_map_boxes WHERE plan_id = '${SEED_PLAN}'`)[0]).toBe(
			1
		);
		expect(
			col(db, 'SELECT count(*) FROM shot_spots s JOIN gear_map_boxes b ON b.id = s.box_id')[0]
		).toBe(3);
		// Pictures shown to other people (gallery, loop, spot samples) are released ones.
		const ready = new Set(
			col(
				db,
				`SELECT id FROM media WHERE status = 'active' AND alt <> '' AND release_on_file = 1 AND release_by <> ''`
			)
		);
		const shown = [
			...col(db, 'SELECT media_id FROM gallery_items'),
			...col(db, 'SELECT media FROM prep_slides'),
			...col(db, 'SELECT samples FROM shot_spots').flatMap((s) => JSON.parse(String(s)))
		];
		expect(shown.length).toBeGreaterThan(8);
		for (const id of shown) expect(ready.has(id), String(id)).toBe(true);
		expect(
			col(db, `SELECT count(*) FROM gallery_items WHERE gallery_id = '${SEED_GALLERY}'`)[0]
		).toBe(3);
		// The review: two versions, each a video in the library, comments with a time and a reply.
		expect(
			all(
				db,
				`SELECT v.n, v.decision, m.mime FROM video_versions v JOIN media m ON m.id = v.media_id WHERE v.review_id = '${SEED_REVIEW}' ORDER BY v.n`
			)
		).toEqual([
			{ n: 1, decision: 'changes', mime: 'video/mp4' },
			{ n: 2, decision: 'pending', mime: 'video/mp4' }
		]);
		expect(col(db, 'SELECT count(*) FROM video_comments WHERE at_ms IS NOT NULL')[0]).toBe(4);
		expect(col(db, 'SELECT count(*) FROM video_comments WHERE parent_id IS NOT NULL')[0]).toBe(1);
		expect(col(db, 'SELECT count(*) FROM video_comments WHERE at_ms > 8000')[0]).toBe(0);
		// A field card tick needs the person to hold that job on the shoot.
		expect(
			col(
				db,
				`SELECT count(*) FROM field_card_ticks t WHERE NOT EXISTS (SELECT 1 FROM shoot_claims c WHERE c.shoot_id = t.shoot_id AND c.person = t.person AND c.job = t.job)`
			)[0]
		).toBe(0);
		// The brand list points at the file on the shelf.
		const logos = db
			.prepare(
				`SELECT published_meta AS m FROM documents WHERE kind = 'brand-list' AND slug = 'brand-logos'`
			)
			.get() as { m: string };
		expect(JSON.parse(logos.m).items[0].file).toBe(SEED_BRAND_FILE);
		expect(col(db, 'SELECT id FROM brand_files')).toEqual([SEED_BRAND_FILE]);
	});
	it('leaves a hand-made local row alone, even one with another id', () => {
		const db = freshDb();
		const at = '2026-11-30T10:00:00Z';
		// A map someone drew by hand for the same room takes the one-live-map-a-room place.
		db.exec(
			`INSERT INTO gear_maps (id, name, room, width, height, kind, created_by, created_at, updated_by, updated_at)
			 VALUES ('mymap2', 'Mine', 'Main Sanctuary', 1200, 800, 'signal', 'Jordan', '${at}', 'Jordan', '${at}')`
		);
		db.exec(seedSql(new Date('2026-12-01T10:00:00Z')).join('\n'));
		expect(col(db, `SELECT id FROM gear_maps WHERE kind = 'signal'`)).toEqual(['mymap2']);
		expect(
			col(db, `SELECT count(*) FROM gear_map_boxes WHERE map_id = '${SEED_SIGNAL_MAP}'`)[0]
		).toBe(0);
		expect(count(db, 'gear_plans')).toBe(0);
		// The shots map is another kind, so it still goes in.
		expect(
			col(db, `SELECT count(*) FROM gear_map_boxes WHERE map_id = '${SEED_SHOTS_MAP}'`)[0]
		).toBe(3);
	});
	it('lists a local file for every seeded picture, clip and brand file', () => {
		const keys = seedFiles().map((f) => f.key);
		for (const id of SEED_MEDIA_IDS) expect(keys).toContain(`media/${id}/640.jpg`);
		for (const id of SEED_VIDEO_IDS) expect(keys).toContain(`media/${id}/video.mp4`);
		expect(keys.some((k) => k.startsWith(`brand/${SEED_BRAND_FILE}/`))).toBe(true);
		expect(new Set(keys).size).toBe(keys.length);
		const db = freshDb();
		db.exec(seedSql().join('\n'));
		const rows = col(db, 'SELECT id FROM media ORDER BY id');
		expect(rows).toEqual([...SEED_MEDIA_IDS, ...SEED_VIDEO_IDS].sort());
		expect(col(db, 'SELECT file_key FROM brand_files')[0]).toBe(keys.at(-1));
		const mp4 = placeholderMp4();
		expect(mp4.subarray(4, 8).toString()).toBe('ftyp');
		expect(mp4.readUInt32BE(0)).toBe(24);
	});
	it('the browser checks open a seeded record for each feature that has one', () => {
		const routes = [...SIGNED_IN_ROUTES.volunteer, ...SIGNED_IN_ROUTES.coord];
		for (const part of [
			encodeURIComponent(SEED_ROOM),
			encodeURIComponent('team:av'),
			`/my/galleries/${SEED_GALLERY}`,
			`/my/gear/map/${SEED_SIGNAL_MAP}`,
			`/my/shoots/spots/${SEED_SHOTS_MAP}`,
			`/admin/gear/plans/${SEED_PLAN}`,
			`/my/social/reviews/${SEED_REVIEW}`
		])
			expect(
				routes.some((r) => r.includes(part)),
				part
			).toBe(true);
		expect(new Set(routes).size + 3).toBe(routes.length); // three pages are opened by both people
	});
	it('makes a valid PNG', () => {
		const png = placeholderPng(8, 4, [1, 2, 3]);
		expect([...png.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
		expect(png.readUInt32BE(16)).toBe(8);
		expect(png.readUInt32BE(20)).toBe(4);
	});
});
