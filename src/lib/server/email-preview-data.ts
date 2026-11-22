// The data behind /admin/emails: the chosen person's real rota rows, turned into the inputs
// the preview builders take. Reads only; nothing is sent. Real one-tap links are signed only
// when the chosen person is the signed-in viewer (a coordinator must not be able to mint a
// working "I'll be there" link for someone else).
import { onRota } from './admin-data.js';
import {
	addDays,
	getMeta,
	listChecklists,
	listPeople,
	openSlots,
	servicesInRange,
	sundaysFor
} from './db.js';
import {
	buildFriday,
	buildMonthly,
	buildWednesday,
	firstName,
	type EmailPreview,
	type PreviewLinks,
	type PreviewRow
} from './email-previews.js';
import { linksFor, type GoEnv } from './go-links.js';
import { publicOrigin } from './origin.js';
import { listDailyStats, computeStats } from './stats.js';
import { toCard } from './team-sundays.js';
import { serviceTime, type ServiceName } from '#lib/team.js';

export const EMAIL_KINDS = ['wednesday', 'friday', 'monthly'] as const;
export type EmailKind = (typeof EMAIL_KINDS)[number];

export const EMAIL_LABELS: Record<EmailKind, string> = {
	wednesday: 'Wednesday',
	friday: 'Friday reminder',
	monthly: 'Monthly update'
};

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

export const isEmailKind = (v: unknown): v is EmailKind =>
	(EMAIL_KINDS as readonly unknown[]).includes(v);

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
	}
): Promise<EmailPreviewData> {
	const [people, meta, lists] = await Promise.all([
		listPeople(db),
		getMeta(db),
		listChecklists(db)
	]);
	const names = onRota(people);
	const wanted = opts.person && names.includes(opts.person) ? opts.person : null;
	const person =
		wanted ??
		(opts.viewerRota && names.includes(opts.viewerRota) ? opts.viewerRota : (names[0] ?? ''));
	const kind: EmailKind = isEmailKind(opts.kind) ? opts.kind : 'wednesday';
	const setup = meta?.setup ?? null;
	const base = { people: names, person, kind };

	const rows = await servicesInRange(db, opts.today, addDays(opts.today, 120));
	const next = rows[0] ?? null;
	if (!person || !next) {
		return { ...base, date: null, preview: null, linkNote: null, noEmail: null };
	}

	const card = toCard(next, person, setup, lists, opts.today);
	const row: PreviewRow = {
		date: next.date,
		special: next.special,
		note: next.note,
		times: (['Traditional', 'Contemporary'] as ServiceName[]).map((service) => ({
			service,
			time: serviceTime(setup, service, next.date, next.special)
		}))
	};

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

	let preview: EmailPreview | null = null;
	let noEmail: string | null = null;
	if (kind === 'wednesday') {
		const open = (await openSlots(db, opts.today, 8)).filter((s) => s.id === next.id).length;
		preview = buildWednesday({ row, jobs: card.jobs, open, links });
	} else if (kind === 'friday') {
		preview = buildFriday({ name: person, row, jobs: card.jobs, links });
		if (!preview)
			noEmail = `${firstName(person)} has no job this Sunday, so gets no Friday reminder.`;
	} else {
		const monthIdx = Number(opts.today.slice(5, 7)) - 1;
		const monthStart = `${opts.today.slice(0, 8)}01`;
		const monthEnd = `${opts.today.slice(0, 8)}31`;
		const mine = (await sundaysFor(db, person, monthStart, 20)).filter(
			(m) => m.service.date <= monthEnd && !m.away && m.jobs.length > 0
		);
		const latest = (await listDailyStats(db, addDays(opts.today, -14))).at(-1);
		const s = latest ?? (await computeStats(db, opts.today));
		preview = buildMonthly({
			name: person,
			month: MONTHS[monthIdx] ?? '',
			stats: {
				fillRate: s.weeks8.rate,
				open: s.weeks8.open,
				onRota: s.people.onRota,
				trained: s.people.trainedAny
			},
			sundays: mine.map((m) => ({
				date: m.service.date,
				jobs: toCard(m.service, person, setup, lists, opts.today).jobs
			})),
			myUrl: `${publicOrigin(env, opts.url)}/my`
		});
	}
	return { ...base, date: next.date, preview, linkNote, noEmail };
}
