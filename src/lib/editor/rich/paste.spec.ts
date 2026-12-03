// Pasted lists from Word, Google Docs and plain text become real lists (placeholder text only).
import { describe, expect, it } from 'vitest';
import { listsFromParagraphs, textToListHtml } from './paste.js';

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

describe('listsFromParagraphs', () => {
	it('turns Word bullet paragraphs into a list, dropping the bullet character', () => {
		const html =
			`<p class=MsoListParagraphCxSpFirst style='mso-list:l0 level1 lfo1'><span style='mso-list:Ignore'>·<span style='font:7.0pt'>&nbsp;&nbsp;</span></span>Switch on the desk</p>` +
			`<p class=MsoListParagraphCxSpLast style='mso-list:l0 level1 lfo1'><span style='mso-list:Ignore'>·<span style='font:7.0pt'>&nbsp;&nbsp;</span></span>Check the mics</p>`;
		expect(squash(listsFromParagraphs(html))).toBe(
			'<ul><li><p>Switch on the desk</p></li><li><p>Check the mics</p></li></ul>'
		);
	});

	it('turns Word numbered paragraphs into a numbered list, with nesting', () => {
		const html =
			`<p style='mso-list:l1 level1 lfo2'><span style='mso-list:Ignore'>1.<span>&nbsp;</span></span>First</p>` +
			`<p style='mso-list:l1 level2 lfo2'><span style='mso-list:Ignore'>o<span>&nbsp;</span></span>Inner</p>` +
			`<p style='mso-list:l1 level1 lfo2'><span style='mso-list:Ignore'>2.<span>&nbsp;</span></span>Second</p>`;
		expect(squash(listsFromParagraphs(html))).toBe(
			'<ol><li><p>First</p><ul><li><p>Inner</p></li></ul></li><li><p>Second</p></li></ol>'
		);
	});

	it('keeps a Word list that starts later than 1', () => {
		const html = `<p style='mso-list:l1 level1 lfo2'><span style='mso-list:Ignore'>3.</span>Third</p>`;
		expect(listsFromParagraphs(html)).toContain('<ol start="3">');
	});

	it('turns typed bullets into a list and keeps the formatting inside', () => {
		const html = `<p><span>• Turn on the <b>projector</b></span></p><p><span>• Open the slides</span></p>`;
		expect(squash(listsFromParagraphs(html))).toBe(
			'<ul><li><p><span>Turn on the <b>projector</b></span></p></li><li><p><span>Open the slides</span></p></li></ul>'
		);
	});

	it('needs two typed numbers in a row, so one "1." paragraph stays a paragraph', () => {
		const one = '<p>1. Not really a list</p><p>Just words</p>';
		expect(listsFromParagraphs(one)).toBe(one);
		const two = '<p>1. Arrive</p><p>2. Set up</p>';
		expect(squash(listsFromParagraphs(two))).toBe(
			'<ol><li><p>Arrive</p></li><li><p>Set up</p></li></ol>'
		);
	});

	it('leaves ordinary paragraphs, real lists and text between runs alone', () => {
		const html = '<p>Hello</p><ul><li>Real</li></ul><p>-5 degrees outside</p>';
		expect(listsFromParagraphs(html)).toBe(html);
		const mixed = '<p>• One</p><h2>Heading</h2><p>• Two</p>';
		expect(squash(listsFromParagraphs(mixed))).toBe(
			'<ul><li><p>One</p></li></ul><h2>Heading</h2><ul><li><p>Two</p></li></ul>'
		);
	});
});

describe('textToListHtml', () => {
	it('makes lists from bulleted or numbered lines', () => {
		expect(squash(textToListHtml('Before\n• One\n• Two\n')!)).toBe(
			'<p>Before</p> <ul><li><p>One</p></li><li><p>Two</p></li></ul>'
		);
		expect(textToListHtml('1) Arrive\n2) Set up')).toContain('<ol>');
	});

	it('returns null for text with no list, and escapes the text', () => {
		expect(textToListHtml('Just a sentence.\nAnother one.')).toBeNull();
		expect(textToListHtml('- <b>not bold</b>')).toContain('&lt;b&gt;');
	});
});

describe('entity decoding in pasted list text', () => {
	it('does not decode an escaped ampersand twice', () => {
		const html = `<p>• Type &amp;lt;b&amp;gt; for bold</p>`;
		const out = squash(listsFromParagraphs(html));
		expect(out).toContain('&amp;lt;b&amp;gt;');
		expect(out).not.toContain('<b>');
	});
});
