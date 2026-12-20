// The tables the Workers keep between requests are named twice (timing.ts for the Worker,
// scripts/data-version-lib.mjs for scripts that write out of band): they must agree, and the
// scripts that write documents must raise the stamp.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	SHARED_TABLES as SCRIPT_TABLES,
	STAMPED_TABLES as SCRIPT_STAMPED,
	bumpSql
} from '../../../scripts/data-version-lib.mjs';
import { seedSql } from '../../../scripts/dev-seed-lib.mjs';
import { memoryD1 } from './d1-sqlite.testutil';
import './guardians'; // adds its own table to the stamped ones
import { SHARED_TABLES, STAMPED_TABLES } from './timing';

describe('shared tables', () => {
	it('are the same list in the Worker and in the scripts', () => {
		expect([...SHARED_TABLES].sort()).toEqual([...SCRIPT_TABLES].sort());
		expect([...STAMPED_TABLES].sort()).toEqual([...SCRIPT_STAMPED].sort());
	});

	it('never hold a table of people’s own rows: those only raise a counter', () => {
		expect([...STAMPED_TABLES].filter((t) => SHARED_TABLES.has(t))).toEqual([]);
	});

	it('bump only a shared table, and raise its stamp each time', () => {
		expect(() => bumpSql('audit')).toThrow();
		const db = memoryD1();
		db.raw.exec(bumpSql('documents', 'people').join('\n'));
		db.raw.exec(bumpSql('documents').join('\n'));
		const rows = db.raw
			// Only the two tables bumped here: a migration may stamp others (0230 stamps jobs).
			.prepare(
				"SELECT name, v FROM data_version WHERE name IN ('documents', 'people') ORDER BY name"
			)
			.all();
		expect(rows).toEqual([
			{ name: 'documents', v: 2 },
			{ name: 'people', v: 1 }
		]);
	});

	it('are bumped by the dev seed and the other scripts that write documents', () => {
		const db = memoryD1();
		db.raw.exec(seedSql(new Date('2026-12-01T10:00:00Z')).join('\n'));
		const v = db.raw.prepare(`SELECT v FROM data_version WHERE name = 'documents'`).get() as {
			v: number;
		};
		expect(v.v).toBe(1);
		for (const f of ['course-seed.mjs', 'restore-backup.mjs'])
			expect(readFileSync(`scripts/${f}`, 'utf8')).toContain('bumpSql(');
	});
});
