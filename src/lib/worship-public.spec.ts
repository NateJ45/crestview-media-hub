import { describe, expect, it } from 'vitest';
import { pageDocks } from './content/hub';
import { defaultPage } from './content/pages';
import { shareCardFor } from './share-cards';
import { worshipPublicOn } from './worship-public';

describe('the public worship page', () => {
	it('stays dark until the band setting is on', () => {
		expect(worshipPublicOn(null)).toBe(false);
		expect(worshipPublicOn({})).toBe(false);
		expect(worshipPublicOn({ bandRota: false })).toBe(false);
		expect(worshipPublicOn({ bandRota: true })).toBe(true);
	});

	it('has a Dock whose items and sections are real block ids', () => {
		const ids = defaultPage('worship').blocks.map((b) => b.id);
		const dock = pageDocks['/worship'];
		for (const item of dock.items) expect(ids).toContain(item.section);
		for (const s of dock.sections) expect(ids).toContain(s);
		expect(ids.at(-1)).toBe('join');
	});

	it('names the leaders with the token, never a typed name, and uses no em-dash', () => {
		const text = JSON.stringify(defaultPage('worship'));
		expect(text).toContain('{worshipLeads}');
		expect(text).not.toContain('Leslie');
		expect(text).not.toContain('\u2014');
	});

	it('gets its own share card, apart from the signed-in workspace', () => {
		expect(shareCardFor('/worship').key).toBe('sing-play');
		expect(shareCardFor('/worship-team/order').key).toBe('worship');
	});
});
