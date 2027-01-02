// The sign-ups list as a leader first sees it (docs/DESIGN.md "Sign-ups list"): who waits comes
// first, each with Reply and the way onto the team, and whoever waits elsewhere has a name to go to.
// Server-rendered markup, placeholder people.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import type { SignupRows } from '#lib/server/enquiries-route.js';
import type { SignupTeam } from '#lib/signups.js';
import SignupList from './SignupList.svelte';

const state = vi.hoisted(() => ({
	page: {
		url: new URL('https://hub.example/admin/enquiries'),
		data: {} as Record<string, unknown>,
		state: {}
	}
}));
vi.mock('$app/state', () => state);

const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const row = (
	o: Partial<SignupRows[number]> & { id: string; name: string }
): SignupRows[number] => ({
	todo: null,
	plan: null,
	suggested: null,
	bring: null,
	stage: 'new',
	contact: `${o.name.split(' ')[0].toLowerCase()}@example.com`,
	question: null,
	job: 'Camera',
	asked: { jobs: 'Camera', sunday: '' },
	when: ago(1),
	emailed: 'sent',
	movedBy: null,
	mine: false,
	movedAt: null,
	teams: ['av'],
	...o
});
const draw = (
	signups: SignupRows,
	o: {
		roles?: AnyRole[];
		teams?: SignupTeam[];
		others?: { team: SignupTeam; waiting: number }[];
		who?: Record<string, string[]>;
		path?: string;
	} = {}
) => {
	state.page.url = new URL(`https://hub.example/admin/enquiries${o.path ?? ''}`);
	state.page.data = {
		myRoles: o.roles ?? rolesOf('coordinator'),
		rota: 'Morgan',
		whoLeads: { names: o.who ?? { av: ['Morgan'] }, write: 'direct', direct: ['worship'] }
	};
	return render(SignupList, {
		props: { signups, teams: o.teams ?? ['av'], others: o.others ?? [] }
	}).body;
};
/** The words on the page, in order. */
const words = (html: string) =>
	html
		.replace(/<[^>]+>/g, ' ')
		.replace(/&quot;/g, '"')
		.replace(/\s+/g, ' ');

beforeEach(() => {
	state.page.url = new URL('https://hub.example/admin/enquiries');
});

describe('the sign-ups list', () => {
	it('puts the longest wait on top, with the one filled button', () => {
		const html = draw([
			row({ id: '1', name: 'Alex New', when: ago(1) }),
			row({ id: '2', name: 'Quinn Waiting', when: ago(5), question: 'Is there parking?' }),
			row({ id: '3', name: 'Sam Answered', stage: 'contacted', movedBy: 'Morgan', mine: true })
		]);
		const text = words(html);
		expect(text.indexOf('Quinn Waiting')).toBeLessThan(text.indexOf('Alex New'));
		expect(text.indexOf('Alex New')).toBeLessThan(text.indexOf('Sam Answered'));
		expect(text).toContain('Waiting since');
		expect(text).toContain('Is there parking?');
		expect(text).toMatch(/Sam Answered .*You answered/);
		// One primary button on the page: the first person's Reply.
		expect(html.match(/class="[^"]*\bprimary\b/g)).toHaveLength(1);
	});

	it('opens the leader’s own mail with the note started, and the add form filled in', () => {
		const html = draw([row({ id: '7', name: 'Quinn New' })]);
		expect(html).toMatch(/href="mailto:quinn@example\.com\?subject=[^"]*&amp;body=Hi%20Quinn/);
		expect(html).toContain('href="/my/team/people?team=av&amp;from=7"');
		// The address itself is in the person's panel, never read out in the list.
		expect(words(html)).not.toContain('quinn@example.com');
	});

	it('names who has the ones waiting on another team, and how to reach them', () => {
		const text = words(
			draw([], {
				others: [{ team: 'worship', waiting: 1 }],
				who: { av: ['Morgan'], worship: ['Jordan'] }
			})
		);
		expect(text).toContain('None for AV');
		expect(text).toContain('1 for Worship is with Jordan.');
		expect(text).toContain('Write to Jordan');
	});

	it('says when a team has no leader, so an admin knows nobody else will answer', () => {
		const many: SignupTeam[] = ['av', 'creative', 'worship'];
		const signups = [row({ id: '4', name: 'Riley Voice', job: 'Vocals', teams: ['worship'] })];
		const admin = { roles: rolesOf('admin'), teams: many };
		expect(words(draw(signups, { ...admin, who: { av: ['Morgan'] } }))).toContain(
			'Band and choir (no leader yet)'
		);
		expect(
			words(draw(signups, { ...admin, who: { av: ['Morgan'], worship: ['Jordan'] } }))
		).not.toContain('no leader yet');
	});

	it('offers a pastor nothing the hub would refuse, on a team of their own or not', () => {
		for (const roles of [['guest', 'pastor'], rolesOf('volunteer', ['pastor'])] as AnyRole[][]) {
			const html = draw([row({ id: '9', name: 'Quinn New', question: 'Is there parking?' })], {
				roles
			});
			expect(words(html)).toContain('Quinn New');
			expect(words(html)).toContain('Waiting since yesterday');
			expect(html).not.toContain('mailto:');
			expect(html).not.toContain('from=9');
			expect(words(html)).not.toMatch(/Reply|They joined|Put back to waiting/);
		}
	});

	it('a pastor who leads a team answers that team, and reads the others', () => {
		const html = draw(
			[
				row({ id: '1', name: 'Quinn Camera' }),
				row({ id: '2', name: 'Avery Photo', teams: ['creative'] })
			],
			{
				roles: rolesOf('volunteer', ['pastor'], ['creative:member', 'creative:lead']),
				teams: ['av', 'creative']
			}
		);
		expect(html).toContain('mailto:avery@example.com');
		expect(html).not.toContain('mailto:quinn@example.com');
	});

	it('an old link to one team narrows the list, and never to a team they do not read', () => {
		const signups = [
			row({ id: '1', name: 'Alex Camera' }),
			row({ id: '2', name: 'Avery Photo', teams: ['creative'] }),
			row({ id: '3', name: 'Riley Voice', teams: ['worship'] })
		];
		const many = { roles: rolesOf('admin'), teams: ['av', 'creative', 'worship'] as SignupTeam[] };
		const band = words(draw(signups, { ...many, path: '?view=band' }));
		expect(band).toContain('Riley Voice');
		expect(band).not.toContain('Alex Camera');
		expect(words(draw(signups, { ...many, path: '?team=creative' }))).not.toContain('Alex Camera');
		expect(words(draw([signups[0]], { path: '?team=creative' }))).toContain('Alex Camera');
	});
});
