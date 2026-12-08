// Creative email previews (docs/REFERENCE.md "Creative emails"): the shoot-week email for a chosen
// person and the leader alerts that would be true now. A lead of Creative or an admin only (a
// plain 404 for anyone else). Read only: nothing is written and nothing is sent. No addresses
// reach the page.
import { env } from 'cloudflare:workers';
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
import { emailHero } from '#lib/server/email-hero.js';
import { requireLead } from '#lib/server/guards.js';
import { publicOrigin } from '#lib/server/origin.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireLead(locals, 'creative', url, 'shoots.manage');
	depends('rota:data');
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
	const wanted = url.searchParams.get('person') ?? '';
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
};
