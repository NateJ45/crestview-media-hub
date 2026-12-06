import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// `Button` is type="button" unless told otherwise, so one inside a form with no `type` does
// nothing at all when pressed: the whole social desk shipped that way. Every <Button> has to
// say what it does: a type, a link, a handler (or a spread that may carry one), or plain
// `disabled`.

function svelteFiles(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
		const path = join(dir, e.name);
		if (e.isDirectory()) return e.name === 'dev' ? [] : svelteFiles(path);
		return e.name.endsWith('.svelte') ? [path] : [];
	});
}

/** The opening tag starting at `from`, stepping over quotes and braces. */
function openingTag(source: string, from: number): string {
	let depth = 0;
	let quote = '';
	for (let i = from + 1; i < source.length; i++) {
		const c = source[i];
		if (quote) {
			if (c === quote) quote = '';
		} else if (c === '"' || c === "'" || c === '`') quote = c;
		else if (c === '{') depth++;
		else if (c === '}') depth--;
		else if (c === '>' && depth === 0) return source.slice(from, i + 1);
	}
	return source.slice(from);
}

const DOES_SOMETHING =
	/\stype\b|\{type\}|\shref\b|\{href\}|\son[a-z]+\s*=|\{on[a-z]+\}|\{\.\.\.|\suse:|\sdisabled(?![={\w])/;

describe('every Button does something when pressed', () => {
	it('has a type, a link, a handler or is plainly disabled', () => {
		const dead: string[] = [];
		for (const file of svelteFiles('src')) {
			const source = readFileSync(file, 'utf8');
			for (const m of source.matchAll(/<Button(?=[\s/>])/g)) {
				if (DOES_SOMETHING.test(openingTag(source, m.index))) continue;
				const line = source.slice(0, m.index).split('\n').length;
				dead.push(`${file.replaceAll('\\', '/')}:${line}`);
			}
		}
		expect(dead).toEqual([]);
	});
});
