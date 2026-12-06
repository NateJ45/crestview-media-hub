import { describe, expect, it } from 'vitest';
import { withView } from './keep-view.js';

describe('withView', () => {
	it('keeps the tab a save was made on', () => {
		expect(withView('?/signOff', '?tab=learning')).toBe('?/signOff&tab=learning');
		expect(withView('?/move&id=3', '?view=board&when=past')).toBe(
			'?/move&id=3&view=board&when=past'
		);
	});

	it("never overrides the form's own value, and leaves one-off params behind", () => {
		expect(withView('?/save&tab=care', '?tab=learning')).toBe('?/save&tab=care');
		expect(withView('?/save', '?tell=1&msg=5')).toBe('?/save');
	});

	it('leaves actions that name a page alone', () => {
		expect(withView('/my/nav/team', '?tab=learning')).toBe('/my/nav/team');
		expect(withView('/admin?/withdraw', '?tab=x')).toBe('/admin?/withdraw');
	});
});
