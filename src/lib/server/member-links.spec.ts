// Every email's buttons land on a page that is there and that its reader may open, and signing
// in comes back to it (flow audit package 9, round 2 finding 3). The emails are drawn from the
// samples, which use the senders' own blocks, so the links are the real ones. Nothing is sent.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { can, type AnyRole, type Capability } from '#lib/capabilities.js';
import { guardCan, safeNext } from './access';
import { SAMPLE_KINDS, sampleMail, type SampleKind } from './email-samples';
import { guestMayOpen } from './guest-pages';

const ORIGIN = 'https://hub.example';

interface Reader {
	who: string;
	role: 'guest' | 'volunteer' | 'coordinator';
	roles: AnyRole[];
}
const AV: Reader = { who: 'AV volunteer', role: 'volunteer', roles: ['volunteer', 'av:member'] };
const PHOTO: Reader = {
	who: 'Creative volunteer',
	role: 'volunteer',
	roles: ['volunteer', 'creative:member']
};
const LEADER: Reader = {
	who: 'leader',
	role: 'coordinator',
	roles: ['coordinator', 'volunteer', 'av:member']
};
const CREATIVE_LEAD: Reader = {
	who: 'Creative leader off the Roster',
	role: 'guest',
	roles: ['creative:member', 'creative:lead']
};
const BAND: Reader = {
	who: 'band member off the Roster',
	role: 'guest',
	roles: ['worship:member']
};
const WORSHIP_LEAD: Reader = {
	who: 'worship leader off the Roster',
	role: 'guest',
	roles: ['worship:lead', 'worship:member']
};

const ADDED: Reader = {
	who: 'member of a team added in the hub',
	role: 'volunteer',
	roles: ['volunteer', 'xyz:member'] as Reader['roles']
};

const ROTA = [AV, PHOTO];
/** Who each email goes to. A new email has to say, or this does not compile. */
const READERS: Record<SampleKind, Reader[]> = {
	// The sign-in and enquiry emails carry their own one-use links, checked in their own specs.
	'sign-in': [],
	'sign-in-child': [],
	enquiry: [LEADER],
	friday: ROTA,
	special: ROTA,
	wednesday: ROTA,
	monthly: ROTA,
	'rota-change': ROTA,
	'team-place': [ADDED],
	'cover-ask': ROTA,
	'av-cover': ROTA,
	covered: ROTA,
	swap: ROTA,
	standby: ROTA,
	news: ROTA,
	// No sign-in needed: its one button is the print page (/go/order), which opens for anyone with the link.
	order: [WORSHIP_LEAD, AV],
	music: [WORSHIP_LEAD],
	academy: ROTA,
	meeting: ROTA,
	'fault-fixed': ROTA,
	'kit-due': ROTA,
	welcome: ROTA,
	'first-sunday': ROTA,
	digest: ROTA,
	dates: ROTA,
	away: ROTA,
	'year-end': ROTA,
	'shoot-week': [PHOTO],
	'shoot-new': [PHOTO],
	'shoot-tomorrow': [PHOTO],
	'event-new': ROTA,
	'event-tomorrow': ROTA,
	'creative-alert': [CREATIVE_LEAD],
	'leaders-cant': [LEADER],
	leaders: [LEADER],
	'leader-note': [LEADER],
	'band-week': [BAND],
	'band-friday': [BAND],
	'band-welcome': [BAND],
	'band-monthly': [BAND],
	'band-cover': [BAND],
	'choir-cover': [BAND],
	'choir-welcome': [BAND],
	'choir-week': [BAND],
	'choir-monthly': [BAND],
	'band-alert': [WORSHIP_LEAD]
};

/**
 * What each page's load asks of its reader: null = any signed-in volunteer. A page an email
 * links to and that is not here fails the test. `or` = the load sends people without the first
 * capability to another page they have (kit to the gear list, This Sunday to the brief).
 */
const PAGES: Record<string, { cap: Capability | null; or?: Capability; team?: 'creative' }> = {
	'/my': { cap: null },
	// The service page of a date, and the redirect that finds today's date (one hop).
	'/my/schedule/next': { cap: 'service.read' },
	'/my/schedule/[date]': { cap: 'service.read' },
	// Also opens for someone who sings or plays that day without it (mayOpenMusic).
	'/music-file/[id]': { cap: 'music.read' },
	'/my/swap': { cap: 'swaps.use' },
	'/my/open-jobs': { cap: null },
	'/my/story': { cap: null },
	'/my/for-you': { cap: 'notices.read' },
	'/my/kit': { cap: 'team.enter' },
	'/my/shoots': { cap: 'shoots.read' },
	'/my/shoots/card/[job]': { cap: 'shoots.read' },
	'/my/shoots/spots': { cap: 'shoots.read' },
	'/wiki/[...slug]': { cap: 'guides.read' },
	'/my/learn/c/[slug]': { cap: null },
	// Left out of the email for someone off the rota (server/shoot-learning.ts).
	'/my/learn/practice/[drill]': { cap: 'practice.play' },
	'/my/events': { cap: 'events.read' },
	'/my/help': { cap: 'gear.read', or: 'shoots.read' },
	'/my/first-sunday': { cap: 'team.enter' },
	'/my/learn': { cap: null },
	'/my/learn/progress': { cap: null },
	'/my/news': { cap: 'news.read' },
	'/my/calendar': { cap: 'team.enter' },
	// Many weeks and its month (the old full rota addresses forward here).
	'/my/schedule': { cap: 'service.read' },
	'/my/schedule/month': { cap: 'service.read' },
	'/my/settings': { cap: null },
	'/admin': { cap: 'rota.read' },
	'/my/team/people': { cap: 'team.directory' },
	'/admin/enquiries': { cap: 'enquiries.read' },
	// Public pages: each one gates its own private parts.
	'/worship-team': { cap: null },
	'/worship-team/band': { cap: null },
	// The band desk is for leaders off the Roster too; its own load checks band.manage.
	'/admin/worship/band': { cap: 'band.manage' }
};

/** Every page address under src/routes, groups dropped, `[x]` as a wildcard. */
function routes(dir = 'src/routes', prefix = ''): RegExp[] {
	const out: RegExp[] = [];
	if (existsSync(join(dir, '+page.server.ts')) || existsSync(join(dir, '+page.svelte')))
		out.push(
			new RegExp(
				`^${prefix.replace(/\[\.\.\.[^\]]+\]/g, '.+').replace(/\[[^\]]+\]/g, '[^/]+') || '/'}$`
			)
		);
	for (const name of readdirSync(dir)) {
		const child = join(dir, name);
		if (statSync(child).isDirectory())
			out.push(...routes(child, /^\(.*\)$/.test(name) ? prefix : `${prefix}/${name}`));
	}
	return out;
}
// `/my/schedule/next` is a redirect (a +server.ts), not a page, and the one address an email may use
// without a date.
// A file of the music is a +server.ts too, and opens itself (routes/music-file).
const ROUTES = [...routes(), /^\/my\/schedule\/next$/, /^\/music-file\/[^/]+$/];

/** The hub addresses an email's buttons and tiles go to (not pictures, not the one-tap links). */
function links(kind: SampleKind): string[] {
	const html = sampleMail(kind, 'sam@example.com', ORIGIN).html;
	const found = [...html.matchAll(/href="https:\/\/hub\.example(\/[^"]*)?"/g)].map((m) =>
		(m[1] ?? '/').replaceAll('&amp;', '&')
	);
	return [...new Set(found)].filter((p) => p !== '/' && !p.startsWith('/go/'));
}

describe('email links', () => {
	it.each(SAMPLE_KINDS.filter((k) => READERS[k].length))('%s', (kind) => {
		for (const link of links(kind)) {
			const url = new URL(link, ORIGIN);
			const path = url.pathname;
			expect(
				ROUTES.some((r) => r.test(path)),
				`${kind}: ${path} is not a page`
			).toBe(true);
			const page =
				PAGES[
					path
						.replace(/^\/my\/schedule\/\d{4}-\d{2}-\d{2}$/, '/my/schedule/[date]')
						.replace(/^\/music-file\/[^/]+$/, '/music-file/[id]')
						.replace(/^\/my\/shoots\/card\/(photo|video)$/, '/my/shoots/card/[job]')
						.replace(/^\/wiki\/.+$/, '/wiki/[...slug]')
						.replace(/^\/my\/learn\/c\/[^/]+$/, '/my/learn/c/[slug]')
						.replace(/^\/my\/learn\/practice\/[^/]+$/, '/my/learn/practice/[drill]')
				];
			expect(page, `${kind}: ${path} is not in PAGES`).toBeDefined();
			// An anchor is dropped by sign-in: only Settings, whose page is the point either way.
			if (path !== '/my/settings') expect(url.hash, `${kind}: ${link}`).toBe('');

			// Signed out: to sign-in, and back to the very same address.
			const out = guardCan({ role: null, roles: [] }, page.cap ?? 'team.enter', url);
			expect(out.ok).toBe(false);
			const back = !out.ok && out.status === 303 ? new URL(out.location, ORIGIN) : null;
			expect(safeNext(back?.searchParams.get('next'))).toBe(path + url.search);

			for (const reader of READERS[kind]) {
				// The settings link is left off the emails of people who have no settings to show.
				if (path === '/my/settings') continue;
				const may = page.cap === null || can(reader.roles, page.cap);
				const or = !!page.or && can(reader.roles, page.or, page.team);
				expect(may || or, `${kind}: the ${reader.who} may not open ${path}`).toBe(true);
				if (reader.role === 'guest' && path.startsWith('/my'))
					expect(
						guestMayOpen(path, reader.roles, false),
						`${kind}: ${path} is shut to the ${reader.who}`
					).toBe(true);
			}
		}
	});

	// PAGES is a copy of the loads' checks: this keeps it honest.
	it('the alerts to leaders open a page that leader may open', () => {
		const opens = (reader: Reader, path: string) => {
			const p = new URL(path, ORIGIN).pathname;
			expect(
				ROUTES.some((r) => r.test(p)),
				p
			).toBe(true);
			expect(can(reader.roles, PAGES[p].cap!), `${reader.who}: ${p}`).toBe(true);
			expect(reader.role !== 'guest' || guestMayOpen(p, reader.roles, false), p).toBe(true);
		};
		opens(WORSHIP_LEAD, '/my/team/people?team=worship&view=band');
		opens(CREATIVE_LEAD, '/my/team/people?team=creative&view=roster');
		opens(CREATIVE_LEAD, '/my/schedule?edit=1');
		opens(LEADER, '/admin');
	});

	it('asks what each load asks', () => {
		const files = (p: string) =>
			['(team)', '(admin)']
				.map((g) => `src/routes/${g}${p}/+page.server.ts`)
				.find((f) => existsSync(f));
		for (const [path, { cap }] of Object.entries(PAGES)) {
			const file = files(path);
			// Guarded by the group's layout, or public.
			if (!cap || !file || path === '/my/help' || path === '/admin/worship/band') continue;
			// Sign-ups checks each of its parts in the route's own module.
			const at = path === '/admin/enquiries' ? 'src/lib/server/enquiries-route.ts' : file;
			expect(readFileSync(at, 'utf8'), path).toContain(`'${cap}'`);
		}
	});
});
