// A leader never picks from code words: every choice in the page editor is said plainly.
import { describe, expect, it } from 'vitest';
import { choiceWords } from './edit';
import { BLOCKS, type Field } from './registry';

describe('choiceWords', () => {
	it('has plain words for every choice', () => {
		const bare: string[] = [];
		const walk = (fields: Field[], at: string) => {
			for (const f of fields) {
				if (f.elsewhere) continue;
				for (const o of f.options ?? [])
					if (o && choiceWords(o, f.name) === o && !/^[A-Z]/.test(o))
						bare.push(`${at}.${f.name}: ${o}`);
				walk(f.of ?? [], `${at}.${f.name}`);
			}
		};
		for (const [type, spec] of Object.entries(BLOCKS)) walk(spec.fields, type);
		expect(bare).toEqual([]);
	});
});
