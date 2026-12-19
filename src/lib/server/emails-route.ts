// /admin/emails is the one page for the hub's emails (step 11, part 4): the emails themselves (the
// default view), the send history (`?view=history`, was /admin/emails/history) and the Creative
// email previews (`?view=creative`, was /admin/creative/emails). Each view is loaded only for the
// people who could open its old page, under that page's own guard, and only the asked view's data
// is read:
//   emails    `emails.edit` and `rota.read` (the old /admin/emails)
//   history   `emails.edit`                 (the old /admin/emails/history)
//   creative  `requireLead(creative, shoots.manage)` (the old /admin/creative/emails)
// A Creative leader who is not an emails editor opens this address and sees only the Creative
// emails view: no menu, none of the other data. Nothing here sends an email; the page's one action
// (a test copy to the leader's own address) stays in the route file and asks `emails.edit` itself.
// The Creative person picker has its own query name (`creativePerson`) so it never mixes with the
// emails page's `person`.
import { env } from 'cloudflare:workers';
import { isHttpError, type ServerLoadEvent } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { EMAIL_VIEWS, type EmailsView } from '#lib/emails-views.js';
import { EMAIL_CONTROLS, switchOn, type ControlKey } from '#lib/email-controls.js';
import { EMAIL_LABELS } from '#lib/email-templates.js';
import { churchTime } from '#lib/push-rules.js';
import {
	alertMail,
	creativeAlerts,
	creativeEmailsOn,
	creativeReaders,
	loadWeek,
	shootWeekMail,
	weekFrom
} from '#lib/server/creative-mail.js';
import { todayIso } from '#lib/server/db.js';
import { loadEmailPreview } from '#lib/server/email-preview-data.js';
import { readControls, shareWords } from '#lib/server/email-controls.js';
import { emailHero } from '#lib/server/email-hero.js';
import { listSends } from '#lib/server/email-sends.js';
import { requireCan, requireLead } from '#lib/server/guards.js';
import { listExtra } from '#lib/server/mail-extra.js';
import { publicOrigin } from '#lib/server/origin.js';

type Event = Pick<ServerLoadEvent, 'url' | 'locals' | 'depends'>;

/** True when the guard lets the person through; a refusal is false, anything else is rethrown. */
function passes(guard: () => unknown): boolean {
	try {
		guard();
		return true;
	} catch (e) {
		if (isHttpError(e)) return false;
		throw e;
	}
}

/** Which views this person may open (each under its old page's own guard). */
export function emailsViewsFor(locals: App.Locals, url: URL) {
	const history = passes(() => requireCan(locals, 'emails.edit', url));
	const emails = history && passes(() => requireCan(locals, 'rota.read', url));
	const creative = passes(() => requireLead(locals, 'creative', url, 'shoots.manage'));
	return { emails, history, creative };
}

async function emailsData(event: Event) {
	const { url, locals } = event;
	const [preview, controls, share] = await Promise.all([
		loadEmailPreview(env.DB, env, {
			viewerRota: locals.rota,
			person: url.searchParams.get('person'),
			kind: url.searchParams.get('email'),
			today: todayIso(),
			url
		}),
		readControls(env.DB),
		shareWords(env.DB)
	]);
	const emails = Object.entries(EMAIL_CONTROLS).map(([key, c]) => ({
		key,
		label: c.label,
		group: c.group,
		state: !c.secrets.length
			? 'Always on'
			: !switchOn(c, (s) => (env as unknown as Record<string, string>)[s])
				? 'Not switched on'
				: controls[key as ControlKey].enabled
					? 'On'
					: 'Off'
	}));
	const mayManage = can(locals.roles ?? [], 'emails.manage');
	const extra = mayManage ? (await listExtra(env.DB)).map((e) => e.address) : [];
	return { ...preview, emails, share, mayManage, extra };
}

async function historyData() {
	const rows = await listSends(env.DB);
	return {
		rows: rows.map((r) => ({ ...r, label: EMAIL_LABELS[r.kind] ?? r.kind })),
		sent: rows.filter((r) => r.purpose === 'send').length
	};
}

/** The Creative previews: the shoot-week email for a chosen person, then the alerts true now. No addresses reach the page. */
export async function creativeData(url: URL) {
	const now = new Date();
	const today = churchTime(now).day;
	const origin = publicOrigin(env) || url.origin;
	const from = weekFrom(today);
	const [week, readers, alerts, hero] = await Promise.all([
		loadWeek(env.DB, from),
		creativeReaders(env.DB, env),
		creativeAlerts(env.DB, new Date(now.getTime() - 48 * 3600_000).toISOString(), today),
		emailHero(env.DB, url.origin, 'shoot-week')
	]);
	const people = readers
		.filter((r) => r.rota)
		.map((r) => r.rota)
		.sort((a, b) => a.localeCompare(b));
	const wanted = url.searchParams.get('creativePerson') ?? '';
	const person = people.includes(wanted) ? wanted : (people[0] ?? '');
	const reader = readers.find((r) => r.rota === person);
	const strip = (m: { subject: string; text: string; html: string }) => ({
		subject: m.subject,
		text: m.text,
		html: m.html
	});
	const mail = reader ? shootWeekMail(week, reader, origin, { hero, assets: url.origin }) : null;
	return {
		on: creativeEmailsOn(env),
		from,
		shoots: week.shoots.length,
		people,
		person,
		preview: mail ? strip(mail) : null,
		alerts: alerts.map((a) => ({
			key: `${a.kind} ${a.ref}`,
			...strip(alertMail(a, 'lead@example.org', origin, { assets: url.origin }))
		}))
	};
}

export async function emailsLoad(event: Event) {
	const { url, locals, depends } = event;
	depends('rota:data');
	const may = emailsViewsFor(locals, url);
	// Nothing at all: the old page's own refusal.
	if (!may.history && !may.creative) requireCan(locals, 'emails.edit', url);
	// A Creative leader with no emails editing sees the Creative previews and nothing else.
	const creativeOnly = may.creative && !may.history;
	const views = EMAIL_VIEWS.filter((v) => may[v]);
	const asked = url.searchParams.get('view') as EmailsView | null;
	let view: EmailsView = views[0];
	if (asked && (EMAIL_VIEWS as readonly string[]).includes(asked)) {
		if (views.includes(asked)) view = asked;
		else if (!creativeOnly) {
			// The old page's refusal for that view.
			if (asked === 'creative') requireLead(locals, 'creative', url, 'shoots.manage');
			else if (asked === 'history') requireCan(locals, 'emails.edit', url);
			else requireCan(locals, 'rota.read', url);
		}
	}
	const base = { view, views, creativeOnly };
	if (view === 'history')
		return { ...base, view: 'history' as const, history: await historyData() };
	if (view === 'creative')
		return { ...base, view: 'creative' as const, creative: await creativeData(url) };
	return { ...base, view: 'emails' as const, ...(await emailsData(event)) };
}
