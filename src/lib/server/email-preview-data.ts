// The data behind the short emails: the chosen person's real rota rows, turned into the
// inputs the builders take, with the coordinators' words (email templates) and the pinned
// Team news. Used by /admin/emails (previews), the template editor (draft words) and
// (the hub senders). Reads only; nothing here
// sends an email. On /admin/emails real one-tap links are signed only when the chosen person
// is the signed-in viewer (a coordinator must not be able to mint a working "I'll be there"
// link for someone else).
import { publishedShare } from './email-controls.js';
import { jobHolderLines, traineesFor } from './friday-extras.js';
import { onRota } from './admin-data.js';
import { readerFor, pinnedForEmail } from './announcements.js';
import {
	addDays,
	getMeta,
	listChecklists,
	listPeople,
	openSlots,
	servicesInRange,
	sundaysFor
} from './db.js';
import { cardCalendar } from './calendar-feed.js';
import { getPublished } from './documents.js';
import { emailHero, libraryHero } from './email-hero.js';
import {
	EMAIL_LOGO_PATH,
	buildFriday,
	buildMonthly,
	buildWednesday,
	firstName,
	type CreativeCover,
	type EmailPreview,
	type PreviewLinks,
	type PreviewRow
} from './email-previews.js';
import type { GridDay } from './email-kit.js';
import { mailJobs } from './mail-words.js';
import { linksFor, type GoEnv } from './go-links.js';
import { publicOrigin } from './origin.js';
import { listDailyStats, computeStats } from './stats.js';
import { teamInputsFor } from './team-members.js';
import { toCard } from './team-sundays.js';
import { servicesOn } from '#lib/slots.js';
import { teamsFor } from '#lib/teams.js';
import {
	EMAIL_KINDS,
	EMAIL_LABELS,
	EMAIL_TEMPLATE_KIND,
	isEmailKind,
	readEmailCopy,
	type EmailCopy,
	type EmailKind
} from '#lib/email-templates.js';
import { serviceTime, type ServiceName } from '#lib/team.js';
import { INBOX_PATH, noticeLink } from '#lib/notices.js';
import { CREATIVE_SLOT_KEYS, NOT_NEEDED, type Service } from '#lib/rota-types.js';
import { rotaDay } from '#lib/full-rota.js';
import { serviceSlots } from '#lib/slots.js';

export { EMAIL_KINDS, EMAIL_LABELS, isEmailKind, type EmailKind };

export interface EmailPreviewData {
	people: string[];
	person: string;
	kind: EmailKind;
	/** The row used, or null when the rota copy has none ahead. */
	date: string | null;
	preview: EmailPreview | null;
	/** Shown on the page, never in the email. */
	linkNote: string | null;
	/** Set when the Friday email does not apply to this person. */
	noEmail: string | null;
}

const MONTHS = [
	'January',
	'February',
	'March',
	'April',
	'May',
	'June',
	'July',
	'August',
	'September',
	'October',
	'November',
	'December'
];

/** The published words for one email, or the defaults when nobody has published any. */
export async function emailCopyFor(db: D1Database, kind: EmailKind): Promise<EmailCopy> {
	const live = await getPublished(db, EMAIL_TEMPLATE_KIND, kind);
	return readEmailCopy(kind, live?.meta);
}

/** The next service row from today, or null when the rota copy has none ahead. */
export async function nextRow(db: D1Database, today: string): Promise<Service | null> {
	return (await servicesInRange(db, today, addDays(today, 120)))[0] ?? null;
}

/** Service jobs on a row that need someone (not a long dash), and how many have someone. */
export function filledOn(row: Service): { filled: number; total: number } {
	const slots = serviceSlots(row.slots)
		.map((k) => (row.slots[k] ?? '').trim())
		.filter((v) => v !== '—');
	return { filled: slots.filter(Boolean).length, total: slots.length };
}

/**
 * Photo and Video cover over some rows (the monthly email's Creative line): Sundays, not
 * special services, whose slot needs someone (not a long dash), and how many have someone.
 * Rows from before the Creative columns (no `photo` key) are not counted.
 */
export function creativeCover(rows: readonly Pick<Service, 'special' | 'slots'>[]): CreativeCover {
	const one = (k: (typeof CREATIVE_SLOT_KEYS)[number]) => {
		const vals = rows
			.filter((r) => !r.special && r.slots[k] !== undefined)
			.map((r) => (r.slots[k] ?? '').trim())
			.filter((v) => v !== '—');
		return { filled: vals.filter(Boolean).length, total: vals.length };
	};
	return { photo: one('photo'), video: one('video') };
}

/**
 * Whether a person's numbers are the Creative team's only: on Creative (Photo or Video marks
 * or slots, or a stored row) and not on AV. Never throws; anything unclear is 'av'.
 */
export async function emailTeamOf(
	db: D1Database,
	person: string,
	today: string
): Promise<'av' | 'creative'> {
	const inputs = await teamInputsFor(db, { rota: person, email: '' }, today);
	const teams = new Set(teamsFor({ ...inputs, rota: person, today }).map((m) => m.team));
	return teams.has('creative') && !teams.has('av') ? 'creative' : 'av';
}

export interface BuildInput {
	person: string;
	kind: EmailKind;
	row: Service;
	today: string;
	url: URL;
	links: PreviewLinks;
	/** Their other services that day, each with its own links (the special-service reminder). */
	also?: { row: Service; links: PreviewLinks }[];
	/** Words to use instead of the published template (the editor's draft). */
	copy?: EmailCopy;
	/** Add "View in the hub" (the previews only). */
	viewInHub?: boolean;
	/** The person's "stop these" page, when the email is one they may stop (friday-mail.ts). */
	unsubscribe?: string;
	settings?: string;
	/** A guardian's copy of a Friday reminder: the child's first name. */
	child?: string;
	/** Pictures from here instead of PUBLIC_ORIGIN: the in-hub preview's own address. */
	assets?: string;
}

/**
 * Moves the hosted pictures (job badges, `/email/*.png`) of a preview from the public address to
 * the page's own, so the enforcing img-src (csp.ts) lets them load wherever the hub runs. Only
 * `<img src>` is touched: links and the text part keep the public address, and a sent email never
 * passes `assets`.
 */
export function rebasePictures(html: string, origin: string, assets: string | undefined): string {
	if (!assets || !origin || assets === origin) return html;
	return html.split(`src="${origin}/email/`).join(`src="${assets}/email/`);
}

/** One person's email for one row: the email, or why there is none (Friday, nothing on). */
export async function buildEmailFor(
	db: D1Database,
	env: GoEnv,
	i: BuildInput
): Promise<{ preview: EmailPreview | null; noEmail: string | null; ics?: string | null }> {
	const out = await buildEmailForInner(db, env, i);
	if (out.preview && i.assets) {
		const origin = publicOrigin(env, i.url);
		out.preview = { ...out.preview, html: rebasePictures(out.preview.html, origin, i.assets) };
	}
	return out;
}

async function buildEmailForInner(
	db: D1Database,
	env: GoEnv,
	i: BuildInput
): Promise<{ preview: EmailPreview | null; noEmail: string | null; ics?: string | null }> {
	const [meta, lists, copy] = await Promise.all([
		getMeta(db),
		listChecklists(db),
		i.copy ? Promise.resolve(i.copy) : emailCopyFor(db, i.kind)
	]);
	const setup = meta?.setup ?? null;
	const card = toCard(i.row, i.person, setup, lists, i.today);
	const origin = publicOrigin(env, i.url) ?? '';
	// The exact notification for this row when they have a job on it, else the inbox.
	const view = !i.viewInHub
		? undefined
		: card.jobs.length
			? noticeLink(`confirm:${i.row.id}`, origin)
			: `${origin}${INBOX_PATH}`;
	const jobs = mailJobs(card, card.jobs);
	const links = view ? { ...i.links, view } : i.links;
	const logo = `${origin}${EMAIL_LOGO_PATH}`;
	// The same picture in the preview as in what is sent (email-hero.ts).
	const extras = {
		hero:
			(await libraryHero(db, i.assets || origin, copy.hero ?? '')) ??
			(await emailHero(db, i.assets || origin, i.kind)),
		unsubscribe: i.unsubscribe,
		settings: i.settings,
		assets: i.assets,
		share: await publishedShare(db)
	};
	const rowFor = (r: Service): PreviewRow => ({
		date: r.date,
		special: r.special,
		note: r.note,
		times: servicesOn(r.slots, r.date).map((service) => ({
			service,
			time: serviceTime(setup, service, r.date, r.special)
		}))
	});
	const row = rowFor(i.row);

	if (i.kind === 'wednesday') {
		const [open, pinned, ahead] = await Promise.all([
			openSlots(db, i.today, 8).then((s) => s.filter((x) => x.id === i.row.id).length),
			readerFor(db, i.person, [], i.today).then((r) => pinnedForEmail(db, r, i.today)),
			servicesInRange(db, i.row.date, addDays(i.row.date, 35))
		]);
		// Who is on this Sunday and the next four: AV jobs only, first names, never contacts or away.
		const upcoming: GridDay[] = ahead
			.filter((s) => new Date(`${s.date}T12:00:00Z`).getUTCDay() === 0)
			.slice(0, 5)
			.map((s) => ({
				date: s.date,
				jobs: rotaDay(s, i.person, [])
					.jobs.filter((j) => j.name !== NOT_NEEDED)
					.map((j) => ({
						role: j.job,
						service: j.service,
						tone: j.tone,
						who: j.name ? firstName(j.name) : '',
						mine: j.mine
					}))
			}));
		return {
			preview: buildWednesday({
				row,
				jobs,
				open,
				links,
				logo,
				name: i.person,
				copy,
				upcoming,
				news: pinned.map((n) => ({ title: n.title, href: `${origin}/my/news/${n.slug}` })),
				newsHref: `${origin}/my/news`,
				filled: filledOn(i.row),
				origin: origin || undefined,
				extras
			}),
			ics: cardCalendar(card),
			noEmail: null
		};
	}
	if (i.kind === 'friday') {
		const trainees = card.jobs.length ? await traineesFor(db) : new Set<string>();
		const linesFor = (r: Service, c: typeof card) =>
			jobHolderLines(
				r,
				i.person,
				c.jobs.map((j) => j.role),
				trainees,
				setup
			);
		const also = (i.also ?? []).map((a) => ({
			...a,
			card: toCard(a.row, i.person, setup, lists, i.today)
		}));
		const preview = buildFriday({
			name: i.person,
			forChild: i.child,
			row,
			jobs,
			extraLines: card.jobs.length ? linesFor(i.row, card) : [],
			links,
			also: also.map((a) => ({
				row: rowFor(a.row),
				jobs: mailJobs(a.card, a.card.jobs),
				extraLines: linesFor(a.row, a.card),
				links: a.links
			})),
			logo,
			copy,
			origin: origin || undefined,
			extras
		});
		return {
			preview,
			ics: preview ? cardCalendar([card, ...also.map((a) => a.card)]) : null,
			noEmail: preview
				? null
				: `${firstName(i.person)} has no job this Sunday, so gets no Friday reminder.`
		};
	}
	const monthIdx = Number(i.today.slice(5, 7)) - 1;
	const monthStart = `${i.today.slice(0, 8)}01`;
	const monthEnd = `${i.today.slice(0, 8)}31`;
	const mine = (await sundaysFor(db, i.person, monthStart, 20)).filter(
		(m) => m.service.date <= monthEnd && !m.away && m.jobs.length > 0
	);
	const team = await emailTeamOf(db, i.person, i.today);
	const latest = (await listDailyStats(db, addDays(i.today, -14))).at(-1);
	const s = latest ?? (await computeStats(db, i.today));
	const creative =
		team === 'creative'
			? creativeCover(await servicesInRange(db, i.today, addDays(i.today, 55)))
			: null;
	return {
		preview: buildMonthly({
			logo,
			name: i.person,
			month: MONTHS[monthIdx] ?? '',
			stats: {
				fillRate: s.weeks8.rate,
				open: s.weeks8.open,
				onRota: s.people.onRota,
				trained: s.people.trainedAny
			},
			team,
			creative,
			sundays: mine.map((m) => ({
				date: m.service.date,
				jobs: mailJobs(m.service, toCard(m.service, i.person, setup, lists, i.today).jobs)
			})),
			myUrl: `${origin}/my`,
			origin: origin || undefined,
			viewUrl: i.viewInHub ? `${origin}${INBOX_PATH}` : undefined,
			copy,
			extras
		}),
		noEmail: null
	};
}

export async function loadEmailPreview(
	db: D1Database,
	env: GoEnv,
	opts: {
		viewerRota: string | null;
		person: string | null;
		kind: string | null;
		today: string;
		url: URL;
		now?: number;
		/** The editor's draft words, previewed before they are published. */
		copy?: EmailCopy;
	}
): Promise<EmailPreviewData> {
	const people = await listPeople(db);
	const names = onRota(people);
	const wanted = opts.person && names.includes(opts.person) ? opts.person : null;
	const person =
		wanted ??
		(opts.viewerRota && names.includes(opts.viewerRota) ? opts.viewerRota : (names[0] ?? ''));
	const kind: EmailKind = isEmailKind(opts.kind) ? opts.kind : 'wednesday';
	const base = { people: names, person, kind };

	const next = await nextRow(db, opts.today);
	if (!person || !next) {
		return { ...base, date: null, preview: null, linkNote: null, noEmail: null };
	}

	// Real links only for the signed-in viewer's own row.
	const own = !!opts.viewerRota && person === opts.viewerRota;
	let links: PreviewLinks = {};
	let linkNote: string | null = null;
	if (!own) {
		linkNote = 'Links are only filled in when you preview your own emails.';
	} else {
		links = await linksFor(
			env,
			person,
			next.id,
			['confirm', 'cant', 'checklist', 'sunday'],
			opts.now ?? Date.now(),
			opts.url
		);
		if (!Object.keys(links).length) linkNote = 'One-tap links are not switched on here.';
	}

	const built = await buildEmailFor(db, env, {
		viewInHub: true,
		person,
		kind,
		row: next,
		today: opts.today,
		url: opts.url,
		links,
		copy: opts.copy,
		// The preview is drawn inside the hub: pictures from this page's own address.
		assets: opts.url.origin
	});
	return { ...base, date: next.date, linkNote, ...built };
}
