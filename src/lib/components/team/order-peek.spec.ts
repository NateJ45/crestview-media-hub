// The order page's "Show cues for" picker: each job shows who is on it as avatars (PersonPeek)
// instead of "(your job)", with a card naming them and linking to their directory profile.
import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import OrderSheet from './OrderSheet.svelte';
import { defaultOrders } from '#lib/order-doc.js';

vi.mock('$app/state', async () => {
	const { HUB_SETTINGS_DEFAULTS } = await import('#lib/hub-settings.js');
	return {
		page: {
			url: new URL('https://hub.example/my/schedule/next?tab=order'),
			data: { settings: HUB_SETTINGS_DEFAULTS, myRoles: ['volunteer'] }
		}
	};
});

const member = (name: string, tone: string, over: Record<string, unknown> = {}) => ({
	name,
	role: tone,
	tone,
	needed: false,
	you: false,
	confirmed: false,
	...over
});

const data = {
	date: '2026-11-29',
	teams: {
		Traditional: [
			member('Sam', 'stream', { you: true }),
			member('Pat', 'sound'),
			member('Jordan', 'sound'),
			member('', 'cam', { needed: true })
		],
		Contemporary: null
	},
	served: ['Traditional'],
	mine: ['stream'],
	usual: defaultOrders(),
	week: {},
	blocking: null,
	unread: [],
	docs: { Traditional: [], Contemporary: [] }
};

describe('order sheet job picker', () => {
	const { body } = render(OrderSheet, {
		props: { data, back: { href: '/my/schedule/next', label: 'This Sunday' } } as never
	});

	it('drops "(your job)" for avatars of who is on each job', () => {
		expect(body).not.toContain('(your job)');
		expect(body).toContain('aria-label="Sound: Pat, Jordan"');
		expect(body).toContain('aria-label="Stream: you"');
		expect(body).toContain('aria-label="Camera: open"');
	});

	it('names them in the card and links each to their profile, never an empty slot', () => {
		expect(body).toContain('You (Sam)');
		expect(body).toContain('href="/my/team/people?who=Pat"');
		expect(body).toContain('href="/my/team/people?who=Jordan"');
		expect(body).toContain('href="/my/team/people?who=Sam"');
		expect(body).toContain('Open');
		expect(body).not.toContain('>?<');
		expect(body).not.toContain('href="/my/team/people?who="');
	});
});
