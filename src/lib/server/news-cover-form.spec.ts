// The team news editor must never put a <form> inside its own <form>: a browser drops the inner
// one while parsing, and Svelte then fails to hydrate the page ("Something went wrong", seen live
// on 2026-12-08 when the cover field drew MediaUpload inside the editor's form). The cover
// field only opens the upload; the page draws NewsCoverUpload after its form closes.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(p, 'utf8');

describe('news cover upload stays outside the editor form', () => {
	it('the cover field draws no form and no MediaUpload', () => {
		const field = read('src/lib/components/content/NewsCoverField.svelte');
		expect(field).not.toMatch(/<form\s/);
		expect(field).not.toMatch(/import MediaUpload|<MediaUpload/);
	});

	it('the page draws NewsCoverUpload after the news form closes', () => {
		const page = read('src/routes/(admin)/admin/news/[slug]/+page.svelte');
		const open = page.indexOf('<form id="news-form"');
		const close = page.indexOf('</form>', open);
		const upload = page.indexOf('<NewsCoverUpload');
		expect(open).toBeGreaterThan(-1);
		expect(upload).toBeGreaterThan(close);
		expect(page.slice(open + 5, close)).not.toMatch(/<form\s/);
	});
});
