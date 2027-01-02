// The three email previews: words, escaping, safe HTML, "#" buttons, and the loader's rule
// that real links exist only for the signed-in viewer. Placeholder names only.
import { layout, monthDay, para } from './email-kit';
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { loadEmailPreview } from './email-preview-data';
import {
	buildFriday,
	buildMonthly,
	buildWednesday,
	type EmailPreview,
	type PreviewRow
} from './email-previews';
import type { MyJob } from './team-sundays';

const row: PreviewRow = {
	date: '2026-11-22',
	special: false,
	note: 'Bring the long cable',
	times: [
		{ service: 'Traditional', time: '9:30' },
		{ service: 'Contemporary', time: '11:00' }
	]
};
const job: MyJob = {
	slot: 'tradSound',
	role: 'Sound',
	service: 'Traditional',
	tone: 'sound',
	time: '9:30',
	arrive: '8:45',
	room: 'Main Sanctuary'
};
const links = {
	confirm: 'https://hub.example.test/go/confirm/abc',
	cant: 'https://hub.example.test/go/cant/abc',
	checklist: 'https://hub.example.test/go/checklist/abc',
	sunday: 'https://hub.example.test/go/sunday/abc'
};

function expectSafe(p: EmailPreview) {
	expect(p.html).not.toMatch(/<script/i);
	expect(p.html).toContain('<meta name="color-scheme" content="light dark">');
	expect(p.html).toContain('<meta name="supported-color-schemes" content="light dark">');
	for (const s of [p.subject, p.preheader, p.html, p.text]) expect(s).not.toContain('—');
}

describe('Wednesday', () => {
	it('says what a job holder has, with the confirm button and a quiet cant link', () => {
		const p = buildWednesday({ row, jobs: [job], open: 2, links });
		expect(p.subject).toBe('This Sunday, November 22');
		expect(p.text).toContain('Services: Traditional, 9:30 am and Contemporary, 11:00 am.');
		expect(p.text).toContain('- Sound, Traditional, 9:30 am');
		expect(p.text).toContain('2 jobs still need someone. Could you help?');
		expect(p.text).toContain(`I'll be there: ${links.confirm}`);
		expect(p.text).toContain(`I can't make it: ${links.cant}`);
		expect(p.html).toContain(`href="${links.confirm}"`);
		expectSafe(p);
	});
	it('offers See this Sunday and no cant link to someone not on', () => {
		const p = buildWednesday({ row, jobs: [], open: 1, links });
		expect(p.text).toContain("You're not on this week.");
		expect(p.text).toContain('1 job still needs someone.');
		expect(p.text).toContain(`See this Sunday: ${links.sunday}`);
		expect(p.text).not.toContain("I can't make it");
		expect(p.text).not.toContain("I'll be there");
	});
	it('leaves out the open line when nothing is open', () => {
		expect(buildWednesday({ row, jobs: [job], open: 0, links }).text).not.toContain('still need');
	});
	it('shows who is on for this Sunday and the next four, with open jobs said plainly', () => {
		const cellJob = (role: string, who: string, mine = false) => ({
			role,
			service: 'Traditional',
			tone: 'sound',
			who,
			mine
		});
		const days = ['2026-12-13', '2026-12-20', '2026-12-27', '2027-01-03', '2027-01-10'].map(
			(date, n) => ({
				date,
				jobs: [cellJob('Sound', 'Sam', n === 0), cellJob('Camera', n === 1 ? '' : 'Pat')]
			})
		);
		const p = buildWednesday({
			row,
			jobs: [job],
			open: 0,
			links,
			upcoming: days,
			origin: 'https://hub.example.org'
		});
		expect(p.text).toContain("WHO'S ON, THIS SUNDAY AND THE NEXT FOUR");
		for (const d of days) expect(p.text).toContain(monthDay(d.date));
		expect(p.text.match(/Traditional Sound: Sam/g)).toHaveLength(5);
		expect(p.text).toContain('Traditional Camera: Still open');
		// the cells: an initial, the job badge, "You" on your own job, "Open" for a gap
		expect(p.html).toContain('/email/job-sound.png');
		expect(p.html).toContain('>You</div>');
		expect(p.html).toContain('>Open</div>');
		expectSafe(p);
	});
	it('has no who-is-on section without the list', () => {
		expect(buildWednesday({ row, jobs: [job], open: 0, links }).text).not.toContain("WHO'S ON");
	});
	it('uses # when there are no links', () => {
		const p = buildWednesday({ row, jobs: [job], open: 0, links: {} });
		expect(p.html).toContain('href="#"');
		expect(p.html).not.toContain('/go/');
	});
});

describe('Friday', () => {
	it('is null with no job', () => {
		expect(buildFriday({ name: 'Sam', row, jobs: [], links })).toBeNull();
	});
	it('lists jobs with room, arrive-by and the row note', () => {
		const p = buildFriday({ name: 'Sam', row, jobs: [job], links })!;
		expect(p.subject).toBe('Your jobs this Sunday, November 22');
		expect(p.text).toContain("Hi Sam, you're on this Sunday");
		expect(p.text).toContain('- Sound, Traditional, 9:30 am, Main Sanctuary');
		expect(p.text).toContain('Arrive by 8:45 am.');
		expect(p.text).toContain('Note: Bring the long cable');
		expect(p.text).toContain(`Open my checklist: ${links.checklist}`);
		expect(p.text).toContain(`I can't make it: ${links.cant}`);
		expectSafe(p);
	});
});

describe('Monthly', () => {
	const stats = { fillRate: 82, open: 5, onRota: 14, trained: 11 };
	it('shows team numbers and the person own Sundays', () => {
		const p = buildMonthly({
			name: 'Sam',
			month: 'November',
			stats,
			sundays: [{ date: '2026-11-22', jobs: [job] }],
			myUrl: 'https://hub.example.test/my'
		});
		expect(p.subject).toBe('Media & Worship in November');
		expect(p.text).toContain('Jobs filled in the next eight weeks: 82%');
		expect(p.text).toContain('Jobs still open: 5');
		expect(p.text).toContain('People on the schedule: 14');
		expect(p.text).toContain('November 22: Sound, Traditional, 9:30 am');
		expect(p.text).toContain('Open My Schedule: https://hub.example.test/my');
		expect(p.text).not.toContain("can't make it");
		expectSafe(p);
	});
	it('gives a Creative-only reader their own slot line and never the AV numbers', () => {
		const p = buildMonthly({
			name: 'Casey',
			month: 'November',
			stats,
			team: 'creative',
			creative: { photo: { filled: 5, total: 8 }, video: { filled: 3, total: 8 } },
			sundays: [],
			myUrl: ''
		});
		expect(p.text).toContain(
			'Photo: 5 of 8 Sundays have someone. Video: 3 of 8 Sundays have someone, in the next eight weeks.'
		);
		expect(p.text).not.toContain('Jobs filled');
		expect(p.text).not.toContain('Jobs still open');
		expect(p.text).not.toContain('People on the schedule');
		expect(p.html).not.toContain('82%');
		expectSafe(p);
	});
	it('says so when there are no Sundays', () => {
		const p = buildMonthly({ name: 'Sam', month: 'November', stats, sundays: [], myUrl: '' });
		expect(p.text).toContain('You have no Sundays this month.');
		expect(p.html).toContain('href="#"');
	});
});

describe('logo', () => {
	it('uses the on-dark Media Team logo from the hub, with its size', () => {
		const origin = 'https://hub.example.test';
		const p = buildFriday({ name: 'Sam', row, jobs: [job], links, origin })!;
		expect(p.html).toContain(
			`<img src="${origin}/email/media-worship-logo-ondark.png" alt="Crestview Media &amp; Worship" width="176" height="43"`
		);
	});
	it('types the team name when the email has no hub address', () => {
		const p = buildFriday({ name: 'Sam', row, jobs: [job], links })!;
		expect(p.html).not.toContain('<img');
		expect(p.html).toContain('Crestview Media &amp; Worship</span>');
	});
});

describe('the email design system (2026-12-08)', () => {
	const origin = 'https://hub.example.test';
	const fri = () =>
		buildFriday({
			name: 'Sam',
			row,
			jobs: [job],
			links,
			origin,
			extras: {
				hero: {
					src: `${origin}/photos/x-1200.jpg`,
					alt: 'A "wide" view',
					width: 1200,
					height: 676
				},
				unsubscribe: `${origin}/go/stop/tok`
			}
		})!;
	it('carries the dark palette for prefers-color-scheme and Outlook.com', () => {
		const p = fri();
		expect(p.html).toContain('@media (prefers-color-scheme:dark)');
		expect(p.html).toMatch(/\.k-card\{background-color:#121D22!important;/);
		expect(p.html).toMatch(/\[data-ogsc\] \.k-ink\{color:#E9EFF2!important;\}/);
		expect(p.html).toMatch(/\[data-ogsb\] \.k-bg\{background-color:#0B1418!important;\}/);
		// The band and the primary button keep their colour under Gmail's inversion.
		expect(p.html).toContain('background-image:linear-gradient(120deg,#1F3B47');
		expect(p.html).toContain('u+.body .g-dif{background:#000;mix-blend-mode:difference;}');
	});
	it('draws Outlook buttons in VML and the rest as block links', () => {
		const p = fri();
		expect(p.html).toContain('<v:roundrect');
		expect(p.html).toContain(`href="${links.checklist}" style="height:48px;`);
	});
	it('shows the hero with its size and words, escaped', () => {
		const p = fri();
		expect(p.html).toContain(
			`<img src="${origin}/photos/x-1200.jpg" alt="A &quot;wide&quot; view" width="600" height="338"`
		);
	});
	it('puts the stop link in the foot and the plain text', () => {
		const p = fri();
		expect(p.html).toContain(`href="${origin}/go/stop/tok"`);
		expect(p.text).toContain(`Stop these emails: ${origin}/go/stop/tok`);
	});
	it('the foot takes a settings page, a why line and a stop link, all escaped', () => {
		const { html, text } = layout({
			subject: 'S',
			preheader: 'P',
			origin,
			blocks: [para('Words')],
			footNote: 'You get this because <you> asked.',
			settings: `${origin}/my/settings#email`,
			unsubscribe: `${origin}/go/stop/tok`
		});
		expect(html).toContain(`href="${origin}/my/settings#email"`);
		expect(html).toContain('Manage email settings');
		expect(html).toContain('You get this because &lt;you&gt; asked.');
		expect(html).toContain('9463 Cincinnati-Columbus Rd.');
		expect(text).toContain(`Manage email settings: ${origin}/my/settings#email`);
		expect(layout({ subject: 'S', preheader: 'P', origin, blocks: [] }).html).not.toContain(
			'Manage email settings'
		);
	});
	it('fills the inbox preview line, so a short preheader is never followed by the body', () => {
		const { html } = layout({ subject: 'S', preheader: 'P', origin, blocks: [para('Words')] });
		const run = html.match(/>P((?:&#847;&zwnj;&nbsp;)+)<\/div>/)![1];
		expect(run.match(/&[^;]+;/g)!.length).toBeGreaterThanOrEqual(250);
	});
	it('a preview inside the hub takes its logo from the page, its links from the hub', () => {
		const { html } = layout({
			subject: 'S',
			preheader: 'P',
			origin,
			assets: 'http://127.0.0.1:5173',
			blocks: []
		});
		expect(html).toContain('src="http://127.0.0.1:5173/email/media-worship-logo-ondark.png"');
		expect(html).toContain(`href="${origin}"`);
	});
	it('gives Gmail a go-to button as microdata, never a script', () => {
		const p = fri();
		expect(p.html).toContain('itemtype="http://schema.org/ViewAction"');
		expect(p.html).toContain(`<link itemprop="target" href="${links.checklist}">`);
		expect(p.html).not.toMatch(/<script/i);
	});
	it('leaves the go-to button out when the link is not filled in', () => {
		const p = buildFriday({ name: 'Sam', row, jobs: [job], links: {}, origin })!;
		expect(p.html).not.toContain('ViewAction');
	});
	it('says who a guardian copy is for', () => {
		const p = buildFriday({ name: 'Sam', row, jobs: [job], links, forChild: 'Alex' })!;
		expect(p.text).toContain('This email is for Alex. You get it as their guardian.');
	});
});

describe('escaping', () => {
	it('escapes rota values in the HTML', () => {
		const evil = '<script>alert(1)</script>';
		const p = buildFriday({
			name: evil,
			row: { ...row, note: evil },
			jobs: [{ ...job, role: evil as MyJob['role'] }],
			links: { checklist: 'https://hub.example.test/a?x="y"&z=1' }
		})!;
		expect(p.html).not.toContain('<script>alert');
		expect(p.html).toContain('&lt;script&gt;');
		expect(p.html).toContain('&quot;y&quot;&amp;z=1');
		expectSafe(p);
	});
});

describe('loadEmailPreview', () => {
	const ENV = {
		LINK_SECRET: 'test-link-secret-not-real',
		PUBLIC_ORIGIN: 'https://hub.example.test'
	};
	const URL_ = new URL('https://hub.example.test/admin/emails');
	const TODAY = '2026-11-21';
	let db: ReturnType<typeof memoryD1>;
	beforeEach(async () => {
		db = memoryD1();
		await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
	});
	const load = (
		o: { viewerRota: string | null; person: string | null; kind: string | null },
		env = ENV
	) =>
		loadEmailPreview(db, env, {
			...o,
			today: TODAY,
			url: URL_,
			now: Date.parse('2026-11-21T15:00:00Z')
		});

	it('fills real links only for the viewer own row', async () => {
		const own = await load({ viewerRota: 'Pat', person: 'Pat', kind: 'friday' });
		expect(own.linkNote).toBeNull();
		expect(own.preview?.html).toContain('/go/checklist/');
		const other = await load({ viewerRota: 'Pat', person: 'Jordan', kind: 'friday' });
		expect(other.linkNote).toBe('Links are only filled in when you preview your own emails.');
		expect(other.preview?.html).not.toContain('/go/');
		expect(other.preview?.html).toContain('href="#"');
	});
	it('links "View in the hub" to the exact item, in the previews', async () => {
		const own = await load({ viewerRota: 'Pat', person: 'Pat', kind: 'friday' });
		expect(own.preview?.text).toContain(
			'View in the hub: https://hub.example.test/my/for-you?item=confirm%3A2026-11-22'
		);
		const monthly = await load({ viewerRota: 'Pat', person: 'Pat', kind: 'monthly' });
		expect(monthly.preview?.text).toContain('View in the hub: https://hub.example.test/my/for-you');
	});
	it('notes when the secret is not set', async () => {
		const d = await load({ viewerRota: 'Pat', person: 'Pat', kind: 'wednesday' }, {
			PUBLIC_ORIGIN: ENV.PUBLIC_ORIGIN
		} as typeof ENV);
		expect(d.linkNote).toBe('One-tap links are not switched on here.');
	});
	it('defaults to the viewer and to Wednesday, and ignores unknown names', async () => {
		const d = await load({ viewerRota: 'Pat', person: 'Nobody', kind: 'bogus' });
		expect(d.person).toBe('Pat');
		expect(d.kind).toBe('wednesday');
		expect(d.date).toBe('2026-11-22');
	});
	it('says a person with no job gets no Friday email', async () => {
		const d = await load({ viewerRota: 'Pat', person: 'Riley', kind: 'friday' });
		expect(d.preview).toBeNull();
		expect(d.noEmail).toBe('Riley has no job this Sunday, so gets no Friday reminder.');
	});
	it('builds the monthly email from live numbers when no stats row exists', async () => {
		const d = await load({ viewerRota: 'Pat', person: 'Pat', kind: 'monthly' });
		expect(d.preview?.subject).toBe('Media & Worship in November');
		expect(d.preview?.text).toContain('People on the schedule:');
		expect(d.preview?.text).toContain('https://hub.example.test/my');
	});
});

describe('pictures, bars and shortcuts (2026-12-03)', () => {
	const origin = 'https://hub.example.test';
	const stats = { fillRate: 82, open: 5, onRota: 14, trained: 11 };
	const all = () => [
		buildWednesday({ row, jobs: [job], open: 1, filled: { filled: 5, total: 6 }, links, origin }),
		buildFriday({ name: 'Sam', row, jobs: [job], links, origin })!,
		buildMonthly({
			name: 'Sam',
			month: 'November',
			stats,
			sundays: [{ date: row.date, jobs: [job] }],
			myUrl: `${origin}/my`,
			origin
		})
	];

	it('draws job badges and shortcuts from the hub, as PNG, never SVG', () => {
		for (const p of all()) {
			expect(p.html).toContain(`${origin}/email/job-sound.png`);
			expect(p.html).toContain('Jump to');
			expect(p.html).not.toMatch(/<svg|\.svg/i);
		}
		const fri = all()[1];
		expect(fri.html).toContain(`href="${origin}/my/schedule/next?tab=order"`);
		expect(fri.html).toContain(`href="${origin}/my/help"`);
		expect(fri.text).toContain(`Order of service: ${origin}/my/schedule/next?tab=order`);
	});

	it('leaves pictures and shortcuts out without an address', () => {
		const p = buildFriday({ name: 'Sam', row, jobs: [job], links })!;
		expect(p.html).not.toContain('<img src="/email');
		expect(p.html).not.toContain('/email/job-');
		expect(p.html).not.toContain('Jump to');
	});

	it('says the filled count in words beside the bar', () => {
		const p = all()[0];
		expect(p.html).toContain('5 of 6 jobs filled');
		expect(p.text).toContain('This Sunday: 5 of 6 jobs filled');
		expect(
			buildWednesday({ row, jobs: [], open: 0, filled: { filled: 6, total: 6 }, links, origin })
				.html
		).toContain('all 6 jobs filled');
	});

	it('stays well under the size Gmail clips (102 KB)', () => {
		for (const p of all()) expect(new TextEncoder().encode(p.html).length).toBeLessThan(90_000);
	});
});

describe('tap targets (2026-12-03)', () => {
	it('makes every button a block link, so the whole surface opens it', () => {
		const p = buildFriday({ name: 'Sam', row, jobs: [job], links })!;
		const anchors =
			p.html.match(/<a href="[^"]*" class="[^"]*" style="display:block;padding[^"]*"/g) ?? [];
		expect(anchors.length).toBe(2);
		expect(p.html).not.toContain('display:inline-block');
	});
	it("shows I can't make it as an outlined button, not a small link", () => {
		const p = buildFriday({ name: 'Sam', row, jobs: [job], links })!;
		expect(p.html).toMatch(
			/border:2px solid #1F3B47[^>]*><a href="https:\/\/hub\.example\.test\/go\/cant\/abc"/
		);
	});
	it('puts job details one to a line', () => {
		const p = buildFriday({
			name: 'Sam',
			row,
			jobs: [job],
			links,
			origin: 'https://hub.example.test'
		})!;
		expect(p.html).toContain('>Traditional, 9:30 am</div>');
		expect(p.html).toContain('>Arrive by 8:45 am</div>');
		expect(p.html).toContain('>Main Sanctuary</div>');
	});
	it('makes each Jump to shortcut one tappable card', () => {
		const p = buildFriday({
			name: 'Sam',
			row,
			jobs: [job],
			links,
			origin: 'https://hub.example.test'
		})!;
		expect(p.html).toMatch(
			/<a href="https:\/\/hub\.example\.test\/my\/help" class="k-soft" style="display:block;text-decoration:none;/
		);
	});
});
