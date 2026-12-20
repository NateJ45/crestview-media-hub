// Direct answers to the parsed questions (#lib/search/intents.ts), never more than the person
// can already see on a page: their own Sundays and training; who is on for the coming Sunday
// (any day only with rota.read), by first name; their meetings; faults for coordinators.
// Returns null when the person may not have this answer, so the words are searched instead.
import { serviceOn, jobWordsOn } from '#lib/service-words.js';
import { jobKeyOf, jobName, jobNamed, jobRecord } from '#lib/catalog.js';
import { can } from '#lib/capabilities.js';
import { JOBS, jobsOf } from '#lib/team.js';
import { NOT_NEEDED, isCreativeSlot } from '#lib/rota-types.js';
import { allSlots, trainingJobOf } from '#lib/slots.js';
import { serviceWords } from '#lib/admin-info.js';
import { addDays, shortDay } from '#lib/search/dates.js';
import type { Intent } from '#lib/search/intents.js';
import type { StructuredAnswer } from '#lib/search/kinds.js';
import { listPeople, listTraining, servicesInRange, sundaysFor } from '../db.js';
import { meetingsFor, personalReader } from '../meetings.js';
import { listFaults } from '../faults.js';
import type { Scope } from './viewer.js';
import { scheduleWeek } from '#lib/schedule-link.js';

const first = (name: string) => name.trim().split(/\s+/)[0] ?? '';

async function nextSunday(db: D1Database, s: Scope): Promise<StructuredAnswer | null> {
	if (!s.rota || !can(s.roles, 'team.enter')) return null;
	const next = (await sundaysFor(db, s.rota, s.today, 12)).find((m) => m.jobs.length && !m.away);
	return {
		intent: 'next-sunday',
		title: next ? `Your next Sunday is ${shortDay(next.service.date)}` : 'Your next Sunday',
		lines: next
			? jobsOf(next.service, s.rota).map((j) => ({
					label: jobName(j.role),
					value: serviceOn(j.service, next.service)
				}))
			: [],
		empty: next ? undefined : 'You are not on the rota for any Sunday yet.',
		link: { label: 'Open My Schedule', href: '/my' }
	};
}

/** May this person see who is on that day? The whole rota, or only the coming Sunday. */
async function rotaView(db: D1Database, s: Scope) {
	if (can(s.roles, 'rota.read')) return { any: true, only: null as string | null };
	const sees =
		can(s.roles, 'team.enter') || can(s.roles, 'worship.enter') || can(s.roles, 'staff.overview');
	if (!sees) return null;
	const soon = await servicesInRange(db, s.today, addDays(s.today, 62));
	return { any: false, only: soon[0]?.date ?? null };
}

async function whoOn(
	db: D1Database,
	s: Scope,
	intent: Extract<Intent, { intent: 'who-on' }>
): Promise<StructuredAnswer | null> {
	const view = await rotaView(db, s);
	if (!view) return null;
	// A day with no rows of its own (a weekday) means the next rows within the week.
	const rows = await servicesInRange(db, intent.date, addDays(intent.date, 6));
	const date = rows[0]?.date ?? intent.date;
	const day = rows.filter((r) => r.date === date);
	const link = can(s.roles, 'rota.read')
		? { label: 'Open the schedule', href: scheduleWeek(date) }
		: can(s.roles, 'team.enter')
			? { label: 'Open the service page', href: '/my/schedule/next' }
			: can(s.roles, 'worship.enter')
				? { label: 'Open the worship page', href: '/worship-team' }
				: { label: 'Open the church overview', href: '/admin/staff' };
	const named = intent.job ? jobName(intent.job) : '';
	const what = named === 'ProPresenter' ? named : named.toLowerCase();
	const title = `${what ? `On ${what}` : 'On the team'}, ${shortDay(date)}`;
	if (!view.any && date !== view.only)
		return {
			intent: 'who-on',
			title,
			lines: [],
			empty: view.only
				? `You can see who is on for the coming Sunday, ${shortDay(view.only)}.`
				: 'There is no coming Sunday on the rota yet.',
			link
		};
	// By job key, so a job added in the hub matches by its key or its name.
	const job: string | null = intent.job;
	const wanted = job && (jobRecord(job) ? jobKeyOf(job) : (jobNamed(job) ?? job));
	const lines = day.flatMap((row) =>
		allSlots(row.slots, row.date)
			.filter((k) => !wanted || trainingJobOf(k) === wanted)
			.filter((k) => row.slots[k] !== NOT_NEEDED)
			// Photo and Video are optional: an empty one is not an open job.
			.filter((k) => row.slots[k] || !isCreativeSlot(k))
			.map((k) => ({
				label: jobWordsOn(k, row),
				value: row.slots[k] ? first(row.slots[k] as string) : 'Nobody yet'
			}))
	);
	return {
		intent: 'who-on',
		title,
		lines,
		empty: lines.length ? undefined : 'Nothing on the rota for that day.',
		link
	};
}

async function nextMeeting(db: D1Database, s: Scope): Promise<StructuredAnswer | null> {
	if (!can(s.roles, 'notices.read')) return null;
	const reader = await personalReader(db, s.rota, s.roles, s.today);
	const [m] = await meetingsFor(db, reader, s.today);
	return {
		intent: 'next-meeting',
		title: m ? m.title : 'Next meeting',
		lines: m
			? [
					{ label: 'When', value: `${shortDay(m.date)}, ${m.start} to ${m.end}` },
					...(m.place ? [{ label: 'Where', value: m.place }] : [])
				]
			: [],
		empty: m ? undefined : 'No meeting is planned for you.',
		link: {
			label: 'Open For you',
			href: m
				? `/my/for-you?g=meetings&item=${encodeURIComponent(`meeting:${m.slug}`)}`
				: '/my/for-you'
		}
	};
}

async function myTraining(db: D1Database, s: Scope): Promise<StructuredAnswer | null> {
	if (!s.rota || !can(s.roles, 'team.enter')) return null;
	const [training, people] = await Promise.all([listTraining(db), listPeople(db)]);
	const me = people.find((p) => p.rota === s.rota);
	const t = training.find((x) => x.name === me?.full || x.name === s.rota);
	const lines = t
		? (
				[
					['Sound', t.sound],
					['ProPresenter', t.pro],
					['Camera', t.camera],
					['Stream', t.stream],
					['Photo', t.photo ?? ''],
					['Video', t.video ?? '']
				] as const
			)
				.filter(([, v]) => /^(trained|training)$/i.test(v.trim()))
				.map(([label, v]) => ({
					label,
					value: /^trained$/i.test(v.trim()) ? 'Trained' : 'Learning'
				}))
		: [];
	return {
		intent: 'my-training',
		title: 'Your training',
		lines,
		empty: lines.length ? undefined : 'Nothing is marked on the training sheet for you yet.',
		link: { label: 'Open job paths', href: '/my/learn/paths' }
	};
}

async function openFaults(db: D1Database, s: Scope): Promise<StructuredAnswer | null> {
	if (!can(s.roles, 'faults.manage')) return null;
	const open = (await listFaults(db)).filter((f) => !f.archivedAt && f.state !== 'fixed');
	return {
		intent: 'open-faults',
		title: `${open.length} open fault${open.length === 1 ? '' : 's'}`,
		lines: open.slice(0, 6).map((f) => ({
			label: f.gearName || 'A fault',
			value: f.what.length > 90 ? `${f.what.slice(0, 89)}…` : f.what
		})),
		empty: open.length ? undefined : 'Nothing is waiting.',
		link: { label: 'Open the fault list', href: '/my/gear/faults' }
	};
}

export function answerIntent(
	db: D1Database,
	scope: Scope,
	intent: Intent
): Promise<StructuredAnswer | null> {
	switch (intent.intent) {
		case 'next-sunday':
			return nextSunday(db, scope);
		case 'who-on':
			return whoOn(db, scope, intent);
		case 'next-meeting':
			return nextMeeting(db, scope);
		case 'my-training':
			return myTraining(db, scope);
		case 'open-faults':
			return openFaults(db, scope);
	}
}
