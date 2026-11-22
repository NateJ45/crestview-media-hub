import { describe, expect, it } from 'vitest';
import {
	compare,
	countRawControls,
	countStyleLines,
	measure
} from '../../scripts/ui-budget-lib.mjs';

const sample = `<script>let a = '<input>';</script>
<input type="text" />
<select><option>1</option></select>
<textarea></textarea>
<table><tr></tr></table>
<Field label="x" />
<style>
	.a {
		color: red;
	}
</style>
`;

describe('ui budget', () => {
	it('counts the lines inside a style block, not its tags', () => {
		expect(countStyleLines(sample)).toBe(3);
		expect(countStyleLines('<p>hi</p>')).toBe(0);
		expect(countStyleLines('<style>.a{}</style>')).toBe(0);
		expect(countStyleLines('<style lang="css">\n.a {}\n.b {}\n</style>')).toBe(2);
	});
	it('counts raw controls in markup only', () => {
		expect(countRawControls(sample)).toBe(4);
		expect(countRawControls('<Field label="x" /><inputs />')).toBe(0);
	});
	it('adds up a list of files', () => {
		expect(
			measure([
				{ path: 'a', source: sample },
				{ path: 'b', source: sample }
			])
		).toEqual({ styleLines: 6, rawControls: 8 });
	});
	it('fails only when a number goes up', () => {
		const base = { styleLines: 10, rawControls: 5 };
		expect(compare({ styleLines: 10, rawControls: 5 }, base)).toEqual([]);
		expect(compare({ styleLines: 9, rawControls: 1 }, base)).toEqual([]);
		expect(compare({ styleLines: 11, rawControls: 5 }, base)).toHaveLength(1);
		expect(compare({ styleLines: 11, rawControls: 6 }, base)).toHaveLength(2);
	});
});
