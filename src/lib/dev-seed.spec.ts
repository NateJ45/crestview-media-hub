// The local dev seed (scripts/dev-seed-lib.mjs): runs on the real migrations, twice, and
// must add nothing the second time and never touch an edited row.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { SEED_NAME, placeholderPng, seedSql } from '../../scripts/dev-seed-lib.mjs';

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
	'practice_results'
];

describe('dev seed', () => {
	it('fills each content kind and is idempotent', () => {
		const db = freshDb();
		db.exec(seedSql(new Date('2026-12-01T10:00:00Z')).join('\n'));
		const kinds = db
			.prepare('SELECT DISTINCT kind FROM documents')
			.all()
			.map((r) => r.kind);
		expect(kinds.sort()).toEqual(['announcement', 'checklist', 'course', 'meeting', 'settings']);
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
		expect(roles).toEqual(['youthApprover', 'youthCreator']);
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
	it('makes a valid PNG', () => {
		const png = placeholderPng(8, 4, [1, 2, 3]);
		expect([...png.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
		expect(png.readUInt32BE(16)).toBe(8);
		expect(png.readUInt32BE(20)).toBe(4);
	});
});
