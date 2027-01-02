// The "Who can" line (docs/DESIGN.md "Who can"): one sentence, always as the capability map has it,
// drawn for the person who may not do the thing and for nobody else.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { can, type AnyRole } from '#lib/capabilities.js';
import { ASK_LABEL, MAX_BODY } from '#lib/chat.js';
import {
	mayDo,
	mayWrite,
	noteBody,
	WHO_CAN,
	whoCanWords,
	writeTeam,
	writeWords,
	type WhoCanWhat,
	type WhoLeads
} from './who-can';

const shown: { url: URL; data: { myRoles?: AnyRole[]; whoLeads?: WhoLeads } } = {
	url: new URL('https://hub.example/my/team/people'),
	data: {}
};
vi.mock('$app/state', () => ({ page: shown }));
const { default: WhoCan } = await import('./components/ui/WhoCan.svelte');

const who = (names: WhoLeads['names'], over: Partial<WhoLeads> = {}): WhoLeads => ({
	names,
	write: 'ask',
	direct: [],
	...over
});
const sam: AnyRole[] = ['volunteer', 'av:member'];

describe('the sentence', () => {
	it('names the leaders of the team, one or many', () => {
		expect(whoCanWords('av', 'on', who({ av: ['Morgan'] }))).toBe(
			"Only the AV team's leader can change who is on: Morgan."
		);
		expect(whoCanWords('av', 'people', who({ av: ['Morgan', 'Jo', 'Pat'] }))).toBe(
			"Only the AV team's leaders can add people or change their jobs: Morgan, Jo and Pat."
		);
	});

	it('says a leader of the team where nobody may be named', () => {
		for (const w of [null, undefined, who({}), who({ av: ['Morgan'] })])
			expect(whoCanWords('creative', 'on', w)).toBe(
				'Only a leader of the Creative team can change who is on.'
			);
	});

	it('says every kind of person who can, where it is not one team alone', () => {
		const w = who({ av: ['Morgan'], creative: ['Casey', 'Jo'], admin: ['Jordan'] });
		expect(whoCanWords('av', 'service', w)).toBe(
			'Only leaders can add or change a service. Morgan leads the AV team.'
		);
		expect(whoCanWords('creative', 'guide', w)).toBe(
			'Only AV and Creative leaders and editors can change a guide. Casey and Jo lead the Creative team.'
		);
		// The worship team's own guides are its leader's to change too, so that is who is named.
		expect(whoCanWords('worship', 'worshipGuide', who({ worship: ['Robin'] }))).toBe(
			'Only AV and Worship leaders and editors can change a worship guide. Robin leads the Worship team.'
		);
		// Creative's leaders cannot change the order, so a team's that can are the ones to ask.
		expect(whoCanWords('creative', 'order', w)).toBe(
			'Only AV and Worship leaders and editors can change the order. Morgan leads the AV team.'
		);
		expect(writeTeam('creative', 'order', w)).toBe('av');
		expect(whoCanWords('av', 'leads', w)).toBe(
			"Only the hub's admin can choose who leads a team: Jordan."
		);
		expect(whoCanWords('av', 'leads', who({}))).toBe(
			'Only a hub admin can choose who leads a team.'
		);
	});

	it('names the admins where a team has no leader to name, to a reader who may hear them', () => {
		const w = who({ av: ['Morgan'], admin: ['Jordan'] }, { write: 'direct', direct: ['admin'] });
		expect(whoCanWords('creative', 'people', w)).toBe(
			"Only a leader of the Creative team can add people or change their jobs. Jordan, the hub's admin, can too."
		);
		expect(writeTeam('creative', 'people', w)).toBe('admin');
		expect(writeWords('creative', 'people', w)).toBe('Write to Jordan');
		expect(mayWrite('creative', 'people', w)).toBe(true);
		expect(whoCanWords('worship', 'service', { ...w, names: { admin: ['Jordan', 'Lee'] } })).toBe(
			"Only leaders can add or change a service. Jordan and Lee, the hub's admins, can too."
		);
	});

	it('agrees with the capability map for every thing and every kind of person', () => {
		const people: [string, AnyRole[]][] = [
			['leaders of AV', ['coordinator']],
			['leaders of Creative', ['volunteer', 'creative:lead']],
			['leaders of Worship', ['volunteer', 'worship:lead']],
			['editors', ['volunteer', 'editor']]
		];
		for (const what of Object.keys(WHO_CAN) as WhoCanWhat[]) {
			const { by } = WHO_CAN[what];
			if (by === 'lead') continue;
			const says = whoCanWords('av', what, null);
			expect(says.includes('editors'), what).toBe(can(people[3][1], by));
			const kinds = people.slice(0, 3).filter(([, roles]) => can(roles, by)).length;
			expect(says.includes('admin'), what).toBe(kinds === 0);
			if (kinds && kinds < 3)
				for (const [name, roles] of people.slice(0, 3))
					expect(says.includes(name.split(' of ')[1]), `${what}: ${name}`).toBe(can(roles, by));
		}
	});
});

describe('who it is said to, and how they can write', () => {
	it('is never said to somebody who can', () => {
		expect(mayDo(['coordinator'], 'on', 'av')).toBe(true);
		expect(mayDo(['coordinator'], 'on', 'creative')).toBe(false);
		expect(mayDo(['volunteer', 'youth:lead'], 'people', 'youth')).toBe(true);
		expect(mayDo(['volunteer', 'youth:lead'], 'people', 'av')).toBe(false);
		expect(mayDo(['admin'], 'leads', 'av')).toBe(true);
		// A guardian looking at a child's hub holds no leader's power there.
		expect(mayDo(['coordinator', 'acting'], 'on', 'av')).toBe(false);
	});

	it('goes to the shared conversation by its own name, or to the leaders themselves', () => {
		const ask = who({ av: ['Morgan'] });
		expect(writeWords('av', 'on', ask)).toBe(ASK_LABEL);
		expect(mayWrite('creative', 'on', ask)).toBe(true);
		const direct = who({ av: ['Morgan'], creative: ['Casey', 'Jo'] }, { write: 'direct' });
		expect(writeWords('av', 'on', direct)).toBe('Write to Morgan');
		expect(writeWords('creative', 'on', direct)).toBe('Write to them');
		expect(mayWrite('av', 'on', direct)).toBe(false);
		expect(mayWrite('av', 'on', { ...direct, direct: ['av'] })).toBe(true);
		expect(mayWrite('av', 'on', { ...ask, write: null })).toBe(false);
		expect(mayWrite('av', 'on', undefined)).toBe(false);
		expect(writeTeam('av', 'leads', ask)).toBe('admin');
	});

	it('starts the note with what it is about, and always leaves room to write', () => {
		expect(noteBody('Camera, Sunday, January 10', ' I can do this one. ')).toBe(
			'About Camera, Sunday, January 10:\nI can do this one.'
		);
		expect(noteBody('', 'Hello')).toBe('Hello');
		// A guide, a lesson: whoever reads the note is one press from the page. Chat draws the link.
		expect(noteBody('the guide "Mics [new]"', 'Step 2.', 'https://hub.example/wiki/mics')).toBe(
			'About [the guide "Mics new"](https://hub.example/wiki/mics):\nStep 2.'
		);
		for (const t of Object.values(WHO_CAN))
			for (const s of t.starts) expect(s.length).toBeLessThan(MAX_BODY / 10);
	});
});

describe('the line on a page', () => {
	beforeEach(() => {
		shown.data = { myRoles: sam, whoLeads: who({ av: ['Morgan'] }) };
	});
	// What was drawn, without the marks Svelte leaves between its parts.
	const html = (props: { can: WhoCanWhat; team?: string; names?: boolean } = { can: 'on' }) =>
		render(WhoCan, { props })
			.body.split('<!--')
			.map((part, i) => (i ? part.slice(part.indexOf('-->') + 3) : part))
			.join('');

	it('says who can, with the button', () => {
		expect(html()).toMatch(/Only the AV team's leader can change who is on:\s*<strong[^>]*>Morgan/);
		expect(html()).toContain(ASK_LABEL);
	});

	it('draws nothing for whoever can, or for a visitor', () => {
		shown.data.myRoles = ['coordinator'];
		expect(html()).not.toContain('Only');
		expect(html({ can: 'on', team: 'creative' })).toContain('Only a leader of the Creative team');
		shown.data = {};
		expect(html()).not.toContain('Only');
	});

	it('leaves the names out where they stand above it, and still writes to them', () => {
		const line = html({ can: 'people', names: false });
		expect(line).toContain('Only a leader of the AV team can add people or change their jobs.');
		expect(line).not.toContain('Morgan');
		expect(line).toContain(ASK_LABEL);
	});

	it('keeps the sentence and drops the button where chat is not open to them', () => {
		shown.data.whoLeads = who({ av: ['Morgan'] }, { write: null });
		expect(html()).toContain('Morgan');
		expect(html()).not.toContain('<button');
	});
});
