// Tests only: a whole church on a made-up day (`unusual-days.spec.ts`). It holds a hub built from the
// fixture rota, a clock the test moves, and the one scheduled road into the hub: the realtime Worker's
// post to `/api/pull`, through the hub's real hook and route (as `cron-team-seats.spec.ts` does).
// Every email is caught at `fetch` and nothing leaves. The bell, the phone notice, home, the service
// page, the leaders' queue, search and the calendar are read by the code the screens call.
import { vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import type { Action, Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';

const SECRET = 'test-notify-secret-not-real';
const ORIGIN = 'https://hub.example.org';
type Db = ReturnType<typeof memoryD1>;
export interface Mail {
	/** The church clock when it went. */
	at: string;
	to: string;
	subject: string;
	text: string;
	html: string;
	/** The calendar file it carries, decoded, or ''. */
	ics: string;
}
export interface Notice {
	kind: string;
	title: string;
	detail: string;
	when?: string;
}

// `cloudflare:workers` is the adapter's stand-in, which takes its env from here.
const env: Record<string, unknown> = {};
Object.assign(globalThis, { __sveltekit_cloudflare_platform: { env } });

/** The AV leader, the Creative leader, and the people who are neither. */
export const AV_LEAD = 'Pat';
export const CREATIVE_LEAD = 'Morgan';

/** A church clock: "2026-12-24 18:00" is six in the evening in Auburn (winter time). */
const instant = (words: string) => new Date(`${words.replace(' ', 'T')}:00-05:00`);

const ics = (m: { attachments?: { content: string }[] }) =>
	(m.attachments ?? [])
		.map((a) => Buffer.from(a.content, 'base64').toString('utf8'))
		.join('\n')
		// A long line is folded; joined up again so words can be found in it.
		.replace(/\r?\n /g, '');

export async function church(
	start: string,
	/** Rota rows to keep from the fixture; by default none, so only the test's own days exist. */
	keep: (id: string) => boolean = () => false
) {
	vi.useFakeTimers({ toFake: ['Date'], now: instant(start) });
	vi.resetModules();
	const mail: Mail[] = [];
	vi.stubGlobal('fetch', async (_: unknown, init?: RequestInit) => {
		if (typeof init?.body === 'string' && init.body.includes('"subject"')) {
			const m = JSON.parse(init.body);
			const at = new Date().toLocaleString('sv-SE', { timeZone: 'America/New_York' }).slice(0, 16);
			mail.push({
				at,
				to: m.to.join(),
				subject: m.subject,
				text: m.text,
				html: m.html,
				ics: ics(m)
			});
		}
		return new Response('{"id":"x"}');
	});
	const db: Db = memoryD1();
	const on = 'WEEK SPECIAL FRIDAY ROTA COVER LEADERS DATES ALERTS'.split(' ');
	Object.assign(env, Object.fromEntries(on.map((k) => [`MAIL_${k}`, 'on'])), {
		DB: db,
		MEDIA: { delete: async () => {}, put: async () => ({}), list: async () => ({ objects: [] }) },
		CREATIVE_EMAILS: 'on',
		NOTIFY_SECRET: SECRET,
		MAIL_API_KEY: 'test-key-not-real',
		MAIL_FROM: 'Crestview Media <media@example.org>',
		LINK_SECRET: 'test-link-secret-not-real',
		PUBLIC_ORIGIN: ORIGIN
	});
	const snap = structuredClone(fixture) as unknown as Snapshot;
	snap.setup.coordinators = AV_LEAD;
	snap.setup.specials = [];
	snap.services = snap.services.filter((s) => keep(s.id));
	// Quinn is on the Roster and on no AV or Creative job: only a team added in the hub has them.
	snap.people.push({
		...structuredClone(snap.people[0]),
		rota: 'Quinn',
		full: 'Quinn Example',
		email: 'quinn@example.com'
	});
	const { seedRota } = await import('./rota-seed.testutil');
	await seedRota(db, snap, instant(start));
	const { HUB_SETTINGS_DEFAULTS } = await import('#lib/hub-settings.js');
	const { saveHubSettings } = await import('./hub-settings');
	await saveHubSettings(
		db,
		{ ...HUB_SETTINGS_DEFAULTS, creativeLeads: [CREATIVE_LEAD] },
		'test',
		'Pat'
	);
	const { grantRole } = await import('./role-grants');
	await grantRole(db, { subject: CREATIVE_LEAD, kind: 'rota', role: 'creativeLead' }, 'Pat');
	const { loadCatalog } = await import('./catalog');
	await loadCatalog(db);
	const { callAction } = await import('./sheet');
	const { refreshMirror } = await import('./sync');
	const { todayIso } = await import('./db');
	const today = () => todayIso(new Date());
	const pull = async () => void (await refreshMirror({ DB: db }, { force: true, who: 'test' }));

	const act = async (a: Action) => {
		const r = await callAction({ DB: db } as never, a);
		await pull();
		return r;
	};

	/** Waits until nothing has been written or sent for a while. */
	const quiet = async () => {
		const mark = () => `${mail.length} ${db.raw.prepare('SELECT total_changes() AS n').get()!.n}`;
		for (let was = '', still = 0; still < 20;) {
			await new Promise((r) => setTimeout(r, 5));
			const now = mark();
			still = now === was ? still + 1 : 0;
			was = now;
		}
	};
	/** What RotaRoom's alarm sends, and everything it starts. */
	const beat = async () => {
		const { handle } = await import('../../hooks.server');
		const { POST } = await import('../../routes/api/pull/+server');
		const url = 'https://hub/api/pull';
		const event = {
			request: new Request(url, {
				method: 'POST',
				headers: { authorization: `Bearer ${SECRET}`, 'content-type': 'application/json' },
				body: JSON.stringify({ force: false, who: 'cron' })
			}),
			url: new URL(url),
			route: { id: '/api/pull' },
			params: {},
			locals: {},
			cookies: { get: () => undefined, set: () => {}, delete: () => {} },
			setHeaders: () => {},
			isDataRequest: false
		};
		const res = await handle({ event, resolve: (e: never) => POST(e) } as never);
		if (res.status !== 200) throw new Error(`the pull answered ${res.status}`);
		await quiet();
	};
	/** Moves the clock, runs the hub's own jobs, and gives back the emails that went. */
	const at = async (words: string, beats = 3): Promise<Mail[]> => {
		vi.setSystemTime(instant(words));
		const from = mail.length;
		for (let n = 0; n < beats; n++) await beat();
		return mail.slice(from);
	};
	/** Only the clock: nothing is run. */
	const clock = (words: string) => void vi.setSystemTime(instant(words));

	const rolesFor = async (person: string): Promise<AnyRole[]> => {
		const row = db.raw.prepare(`SELECT email FROM people WHERE rota = ?`).get(person) as
			{ email: string } | undefined;
		const { accessByEmail } = await import('./sign-in-access');
		const who = row && (await accessByEmail(db, row.email, ''));
		return who ? who.roles : [];
	};
	const notices = async (person: string, phone: boolean) => {
		const { forYou, FOR_YOU_SOURCES } = await import('./for-you');
		const { PUSH_SOURCES } = await import('./push');
		const list = await forYou(
			db,
			{
				rota: person,
				roles: await rolesFor(person),
				today: today(),
				now: new Date().toISOString()
			},
			phone ? PUSH_SOURCES : FOR_YOU_SOURCES,
			{ everything: phone }
		);
		return list.items;
	};
	/** The bell, as words. */
	const bell = async (person: string): Promise<Notice[]> =>
		(await notices(person, false)).map((i) => ({
			kind: i.kind,
			title: i.title,
			detail: i.detail,
			when: i.when
		}));
	/** What each waiting item would say on a phone, one at a time. */
	const phone = async (person: string): Promise<string[]> => {
		const { pushable, messageFor } = await import('#lib/push-rules.js');
		return (await notices(person, true))
			.filter(pushable)
			.map((i) => messageFor([i], 1))
			.map((m) => `${m.title} | ${m.body}`);
	};
	/** "Needs you", as words. */
	const queue = async (): Promise<string[]> => {
		const { adminQueue, queueInputFrom } = await import('#lib/admin-queue.js');
		const { overviewData } = await import('./admin-data');
		const { offersForAdmin } = await import('./slot-offers');
		const o = await overviewData(db, today());
		const input = queueInputFrom(
			{ ...o, offers: await offersForAdmin(db, today()), signOffs: [] } as never,
			{ enquiries: 0, day: (iso) => iso, sync: 'ok' }
		);
		return adminQueue(input).map((r) => `${r.title} | ${r.detail}`);
	};
	/** The service page as one person reads it, with everything that streams in. */
	const page = async (person: string, date: string) => {
		const { loadServicePage } = await import('./service-page/index');
		const roles = await rolesFor(person);
		const p = await loadServicePage(
			db,
			{ roles, rota: person, person, acting: false },
			date,
			today()
		);
		return { ...p, yours: await p.yours, lead: await p.lead, choir: await p.choir };
	};
	/** Home's dates for one person: the rota's, then a team added in the hub's. */
	const home = async (person: string) => {
		const { loadMySundays } = await import('./team-sundays');
		const { myTeamCards } = await import('./team-part');
		const { myRequests } = await import('./requests');
		const { openJobsFor } = await import('./slot-offers');
		const now = new Date();
		const mine = await loadMySundays(db, person, today(), now);
		return {
			cards: [
				...(mine.next ? [mine.next] : []),
				...mine.upcoming,
				...(await myTeamCards(db, person, today(), now))
			],
			handed: mine.handedBack ?? [],
			asks: await myRequests(db, person, today()),
			open: await openJobsFor(db, person, today())
		};
	};
	const search = async (person: string): Promise<string[]> => {
		const { buildSearchIndex } = await import('./search-sources');
		const { items } = await buildSearchIndex(db, {
			roles: await rolesFor(person),
			rota: person,
			today: today()
		});
		return items.map((i) => [i.title, i.where, i.text].filter(Boolean).join(' | '));
	};
	const feed = async (person: string): Promise<string> => {
		const { buildFeed } = await import('./calendar-feed');
		const { todayIso: iso } = await import('./db');
		return ((await buildFeed(db, person, iso(new Date()), new Date(), ORIGIN)) ?? '').replace(
			/\r?\n /g,
			''
		);
	};
	/** "I can't make it", exactly as the form and the one-tap link write it. */
	const cant = async (person: string, id: string, note = '') => {
		const { cantMakeIt } = await import('./team-actions');
		const r = await cantMakeIt(
			{ db, sheet: env as never, refresh: pull } as never,
			person,
			id,
			note,
			today()
		);
		await quiet();
		return r;
	};
	const yes = async (person: string, id: string) => {
		const { confirm } = await import('./confirmations');
		return confirm(db, person, id, today());
	};
	/** A team added in the hub with one job, its emails switched on: the job's seat on a row. */
	const addTeam = async (name: string, job: string, members: string[], lead: string) => {
		const { createTeam } = await import('./teams-manage');
		const { hubCatalogAction } = await import('./catalog');
		const { loadTeamFeatures, loadTeamNames } = await import('./teams-db');
		const { saveControl } = await import('./email-controls');
		await createTeam(db, AV_LEAD, ['admin'], { key: 'xyz', name });
		await loadTeamNames(db);
		await loadTeamFeatures(db);
		const { addTeamMember } = await import('./team-members');
		for (const subject of [...members, lead])
			await addTeamMember(
				db,
				{ subject, kind: 'rota', team: 'xyz', level: subject === lead ? 'lead' : 'member' },
				AV_LEAD
			);
		await hubCatalogAction(db, {
			action: 'addJob',
			by: AV_LEAD,
			team: 'xyz',
			name: job,
			hue: 'cam',
			icon: 'mic',
			arriveMinutes: 15
		} as Action);
		const key = (await loadCatalog(db)).jobs.find((j) => j.name === job)!.key;
		await saveControl(db, 'team-place', { enabled: true, day: 0, hour: 9 }, new Date());
		await pull();
		return (id: string, person: string) => {
			db.raw
				.prepare(
					`INSERT INTO assignments (service_id, slot, person, changed_at, changed_by) VALUES (?, ?, ?, ?, ?)`
				)
				.run(id, `trad:${key}:1`, person, new Date().toISOString(), AV_LEAD);
			return pull();
		};
	};
	return {
		addTeam,
		db,
		mail,
		env,
		act,
		pull,
		at,
		clock,
		beat,
		quiet,
		bell,
		phone,
		queue,
		page,
		home,
		search,
		feed,
		cant,
		yes,
		today,
		rolesFor
	};
}
export type Church = Awaited<ReturnType<typeof church>>;

export function closeChurch() {
	vi.useRealTimers();
	vi.unstubAllGlobals();
}
