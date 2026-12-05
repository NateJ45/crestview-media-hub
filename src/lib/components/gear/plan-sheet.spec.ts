// The plan sheet is printed and handed round: it must never carry a price or a person's name.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = readFileSync('src/lib/components/gear/PlanSheet.svelte', 'utf8');
const page = readFileSync('src/routes/(admin)/admin/gear/plans/[id]/sheet/+page.server.ts', 'utf8');

describe('the plan sheet', () => {
	it('shows a check as Checked or Not yet, never who ticked it', () => {
		expect(src).not.toMatch(/doneBy|updatedBy/);
		expect(src).toContain("'Checked' : 'Not yet'");
	});
	it('has no price or cost wording', () => {
		expect(src.toLowerCase()).not.toMatch(/\b(price|cost|budget|\$)\b/);
	});
	it('is for leaders only and writes nothing', () => {
		expect(page).toContain("requireCan(locals, 'gear.manage', url)");
		expect(page).not.toMatch(/\.run\(|actions/);
	});
	it('prints Letter landscape', () => {
		expect(src).toMatch(/size:\s*letter landscape/);
	});
});
