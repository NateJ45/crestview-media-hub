// The footer and sign-in page link to /privacy only while it is published (page.data.privacyLive
// from the public layout), and the page body draws plain text with the coordinators' names.
import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';

const state = vi.hoisted(() => ({
	page: {
		url: new URL('https://hub.example/'),
		data: {} as Record<string, unknown>
	}
}));
vi.mock('$app/state', () => state);

const { default: Closing } = await import('./Closing.svelte');
const { default: PrivacyBody } = await import('./PrivacyBody.svelte');
const { default: SignIn } = await import('../../../routes/(public)/sign-in/+page.svelte');

const signIn = () =>
	render(SignIn, {
		props: { data: { next: '/my', linkProblem: false }, form: null } as never
	}).body;

describe('privacy links', () => {
	it('are hidden while the page is not published', () => {
		state.page.data = { privacyLive: false, coordinators: ['Sam'] };
		expect(render(Closing).body).not.toContain('href="/privacy"');
		state.page.url = new URL('https://hub.example/sign-in');
		expect(signIn()).not.toContain('href="/privacy"');
		state.page.url = new URL('https://hub.example/');
	});

	it('show in the footer and on sign in once it is', () => {
		state.page.data = { privacyLive: true, coordinators: ['Sam'] };
		expect(render(Closing).body).toContain('href="/privacy"');
		state.page.url = new URL('https://hub.example/sign-in');
		expect(signIn()).toContain('href="/privacy"');
		state.page.url = new URL('https://hub.example/');
	});
});

describe('PrivacyBody', () => {
	it('fills {coordinators} and draws headings and lists as elements', () => {
		state.page.data = { coordinators: ['Sam', 'Pat'] };
		const { body } = render(PrivacyBody, {
			props: { body: '## Asking\n\nAsk {coordinators}.\n\n- One <b>two</b>' }
		});
		expect(body).toMatch(/<h2[^>]*>Asking<\/h2>/);
		expect(body).toContain('Ask Sam or Pat.');
		expect(body).toContain('&lt;b>two&lt;/b>');
	});
});
