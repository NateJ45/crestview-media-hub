// The teams on a date, drawn (PeopleTab.svelte): "1 needed" always answers a press while the day is
// ahead, whoever is looking, and somebody who may take the place has "I'll do it". Placeholder names.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import type { AnyRole } from '#lib/capabilities.js';
import type { OpenJob } from '#lib/server/slot-offers.js';
import type { LeadSeat } from '#lib/service-lead.js';
import type { PeoplePart, PersonSeat, TeamCard } from '#lib/service-page.js';
import type { WhoLeads } from '#lib/who-can.js';

const shown: { url: URL; data: { myRoles?: AnyRole[]; whoLeads?: WhoLeads } } = {
	url: new URL('https://hub.example/my/schedule/2027-01-10'),
	data: {}
};
vi.mock('$app/state', () => ({ page: shown }));
vi.mock('$app/navigation', () => ({ invalidateAll: async () => {} }));
const { default: PeopleTab } = await import('./PeopleTab.svelte');
const { default: PersonPanel } = await import('./PersonPanel.svelte');
const { default: PickPeople } = await import('./PickPeople.svelte');

const seat = (key: string, job: string, name = ''): PersonSeat => ({
	key,
	job,
	name,
	mark: name ? 'yes' : 'open',
	you: false,
	tone: null,
	optional: false
});
const card = (team: string, label: string, seats: PersonSeat[], yours = false): TeamCard => ({
	team,
	label,
	seats,
	total: seats.length,
	filled: seats.filter((s) => s.name).length,
	yes: seats.filter((s) => s.name).length,
	yours
});
const people = (): PeoplePart => ({
	services: [
		{
			rowId: 'r1',
			id: 'r1:contemporary',
			title: 'Contemporary',
			time: '9:00 am',
			room: 'Hall',
			special: false,
			cards: [
				card(
					'av',
					'AV Team',
					[seat('contSound', 'Sound'), seat('contCam', 'Camera', 'Riley')],
					true
				),
				card('band', 'Band', [seat('band:keys:1', 'Keys')])
			],
			total: 3,
			filled: 1,
			yes: 1,
			mine: true,
			folded: false
		}
	],
	events: [
		{
			id: 'e 1',
			title: 'Youth night',
			time: '6:00 pm',
			place: 'Hall',
			crew: [{ job: 'Sound', names: [], open: 1 }]
		}
	],
	standby: '',
	learning: '',
	away: null
});
const offer: OpenJob = {
	serviceId: 'r1',
	date: '2027-01-10',
	special: false,
	note: '',
	slot: 'contSound',
	job: 'Sound',
	service: 'contemporary',
	tone: 'sound',
	time: '9:00 am',
	arrive: '8:15 am'
};
const draw = (props: { past?: boolean; offers?: OpenJob[] } = {}) =>
	render(PeopleTab, { props: { people: people(), date: '2027-01-10', ...props } }).body;
/** What each "1 needed" on the page is, top to bottom: the team's own line, then the job's. */
const needed = (html: string) =>
	[...html.matchAll(/<(button|a|span)[^>]*class="pill[^"]*"[^>]*>\s*1 needed/g)].map((m) => m[1]);

describe('"1 needed" on a date', () => {
	beforeEach(() => {
		shown.data = {
			myRoles: ['volunteer', 'av:member'],
			whoLeads: { names: { av: ['Morgan'], worship: ['Jo'] }, write: 'ask', direct: [] }
		};
	});

	it('is there to be pressed, for a volunteer as for the leader', () => {
		const all = ['button', 'button', 'button', 'button', 'a'];
		expect(needed(draw())).toEqual(all);
		shown.data.myRoles = ['admin'];
		expect(needed(draw())).toEqual(all);
		expect(draw()).toContain('href="/my/events?open=e%201"');
	});

	it('asks for nobody once the day has gone', () => {
		const html = draw({ past: true, offers: [offer] });
		expect(needed(html)).toEqual([]);
		expect(html).toContain('Nobody');
		expect(html).not.toContain("I'll do it");
		expect(html).not.toContain('can change who is on');
	});

	it('has "I\'ll do it" beside the one place they may take, and no second Tab stop for it', () => {
		const html = draw({ offers: [offer] });
		expect(html.match(/I'll do it/g)).toHaveLength(1);
		expect(html.match(/tabindex="-1"/g)).toHaveLength(1);
		shown.data.myRoles = ['admin'];
		expect(draw({ offers: [offer] })).not.toContain("I'll do it");
	});

	it('says once who can change their own team, and names answer too', () => {
		const html = draw();
		expect(html.match(/can change who is on/g)).toHaveLength(1);
		expect(html).toMatch(/<button[^>]*class="row[^"]*"[^>]*>(?:(?!<\/button>)[\s\S])*Riley/);
		shown.data.myRoles = ['admin'];
		expect(draw()).not.toContain('can change who is on');
		expect(draw()).not.toMatch(/<button[^>]*class="row[^"]*"/);
	});
});

describe('somebody who is not a good fit', () => {
	const held = (more: Partial<LeadSeat> = {}): LeadSeat => ({
		key: 'r1|tradCamera',
		team: 'av',
		rowId: 'r1',
		slot: 'tradCamera',
		band: null,
		person: 'Riley',
		candidates: [],
		others: [],
		ask: null,
		pick: '',
		saidNo: '',
		...more
	});

	it('has every reason in their own panel, before anything else', () => {
		const why = ['Asked not to do this job', 'Not trained yet'];
		const props = {
			name: 'Riley',
			mark: 'wait' as const,
			onchange: () => {},
			ondone: () => {}
		};
		const html = render(PersonPanel, { props: { ...props, seat: held({ check: why }) } }).body;
		for (const w of why) expect(html).toContain(w);
		expect(html.indexOf('To check')).toBeGreaterThan(0);
		expect(html.indexOf('To check')).toBeLessThan(html.indexOf('Answer'));
		expect(render(PersonPanel, { props: { ...props, seat: held() } }).body).not.toContain(
			'To check'
		);
	});

	it('names the ones nobody has trained in one line, with no button to put them on', () => {
		const seat = held({
			person: '',
			others: [{ name: 'Sam', label: 'Sam', why: 'Away that day' }],
			untrained: ['Casey', 'Lee']
		});
		const html = render(PickPeople, { props: { seats: [seat], ondone: () => {} } }).body;
		expect(html.match(/Put on anyway/g)).toHaveLength(1);
		expect(html).toContain('Not trained for Camera yet: Casey and Lee.');
		expect(html).toContain('href="/my/team/people?open=camera"');
	});
});
