// A new sign-up answered on "Needs you" (docs/DESIGN.md "Fault and sign-up rows"): what they asked and
// how long they have waited, and, for somebody who only reads, who answers them. Placeholder people.
import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import SignupAnswer from './SignupAnswer.svelte';

const state = vi.hoisted(() => ({
	page: {
		url: new URL('https://hub.example/admin'),
		data: {} as Record<string, unknown>,
		state: {}
	}
}));
vi.mock('$app/state', () => state);

const draw = (roles: AnyRole[]) => {
	state.page.data = {
		myRoles: roles,
		rota: 'Jordan Lee',
		whoLeads: { names: { av: ['Morgan'] }, write: 'direct', direct: [] }
	};
	const html = render(SignupAnswer, {
		props: {
			enquiry: {
				id: '7',
				name: 'Quinn New',
				contact: 'quinn@example.com',
				job: 'Camera',
				asked: { jobs: 'Camera', sunday: '' },
				team: 'av',
				when: '2026-12-31T15:00:00Z',
				emailed: 'failed',
				question: 'Is there parking?'
			},
			now: Date.parse('2027-01-02T20:00:00Z')
		}
	}).body;
	return { html, words: html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ') };
};

describe('a sign-up on Needs you', () => {
	it('says what they asked, how long they have waited and that the email did not go', () => {
		const { html, words } = draw(rolesOf('coordinator'));
		expect(words).toContain('Signed up for Camera');
		expect(words).toContain('They asked Is there parking?');
		expect(words).toContain('Waiting since Thursday');
		expect(words).toContain('Email not sent');
		expect(html).toContain('action="?/enquiryDone"');
		// Nothing asks whether it was sent until Reply has been pressed.
		expect(words).not.toContain('Did you send it?');
	});

	it('tells a pastor who answers, and holds no form of theirs to press', () => {
		for (const roles of [['guest', 'pastor'], rolesOf('volunteer', ['pastor'])] as AnyRole[][]) {
			const { html, words } = draw(roles);
			expect(words).toContain('Signed up for Camera');
			expect(words).toMatch(/Only .*Morgan/);
			expect(html).not.toContain('<form');
		}
	});
});
