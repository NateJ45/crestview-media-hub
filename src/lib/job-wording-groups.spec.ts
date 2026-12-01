import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { JOB_FIELD_INFO, JOB_FIELDS, JOB_GROUPS } from './job-wording.js';

const cardSource = readFileSync(
	new URL('./components/blocks/parts/JobCardsGrid.svelte', import.meta.url),
	'utf8'
);
const draws = (field: string) => new RegExp(`\\bjob\\.${field}\\b`).test(cardSource);

describe('job wording field groups', () => {
	it('every field has a known group and none is missing or doubled', () => {
		const groups = new Set(JOB_GROUPS.map((g) => g.key));
		expect(JOB_FIELD_INFO.map((i) => i.key).sort()).toEqual([...JOB_FIELDS].sort());
		for (const i of JOB_FIELD_INFO) expect(groups.has(i.group)).toBe(true);
	});

	it('the card fields are exactly the ones the job card draws', () => {
		const drawn = JOB_FIELDS.filter(draws);
		const card = JOB_FIELD_INFO.filter((i) => i.group === 'card').map((i) => i.key);
		expect([...card].sort()).toEqual([...drawn].sort());
	});

	it('the job page fields are not on the card', () => {
		for (const i of JOB_FIELD_INFO.filter((x) => x.group === 'page'))
			expect(draws(i.key)).toBe(false);
	});
});
