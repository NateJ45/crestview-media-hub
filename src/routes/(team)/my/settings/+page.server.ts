// Settings (/my/settings): appearance and text size (the shared ThemeChoice and TextSizeChoice),
// the calendar feed, the devices this person is signed in on with "Sign out other devices", and
// "Show Get set up again", the passkey row. Open to everyone signed in (flow audit 2026-12-11: text
// size and theme must always work). Someone off the rota (role guest) gets what is keyed to them:
// appearance, notifications, phones, devices, passkeys and, on the band, a feed of their band seats;
// the parts keyed by a Roster name (emails, Get set up) are hidden for them, never borrowed from a
// Roster person with the same name. The person is always locals, never a form field.
import { error, fail } from '@sveltejs/kit';
import {
	EMAIL_SETTINGS,
	isEmailSetting,
	isChoiceFor,
	CHOICE_WORDS,
	type EmailSetting
} from '#lib/email-settings.js';
import { choicesFor, setChoice } from '#lib/server/mail-optout.js';
import { holdKeys, holdsOf } from '#lib/server/email-holds.js';
import { HOLD_ALL } from '#lib/email-holds.js';
import { kindOnUnlessOff } from '#lib/server/member-mail.js';
import { env } from 'cloudflare:workers';
import { getAuth } from '#lib/server/auth-instance.js';
import { feedLinks, feedReminder, setFeedReminder } from '#lib/server/calendar-feed.js';
import { isOnChoir } from '#lib/server/choir.js';
import { audit } from '#lib/server/db.js';
import { listDevices } from '#lib/server/devices.js';
import { firstRunFor, resetFirstRun } from '#lib/server/first-run.js';
import { noticePrefs, saveNoticePrefs } from '#lib/server/for-you.js';
import { personKey } from '#lib/server/person-key.js';
import { teamFocusOnFor } from '#lib/server/hub-settings.js';
import { setShowEverything } from '#lib/server/nav-prefs.js';
import { devicesFor, pushStatus, removeOtherSessions } from '#lib/server/push.js';
import { defaultPrefs, groupCanPush, GROUPS } from '#lib/notices.js';
import { requireCan, requireRole } from '#lib/server/guards.js';
import { isBandMember } from '#lib/server/band-rota.js';
import { can } from '#lib/capabilities.js';
import { setShootReminders, shootRemindersOn } from '#lib/server/shoot-reminders.js';
import { showFirstRun } from '#lib/first-run.js';
import type { Actions, PageServerLoad } from './$types';

async function currentSessionId(origin: string, headers: Headers): Promise<string | null> {
	try {
		const s = await getAuth(origin).api.getSession({ headers });
		return s?.session.id ?? null;
	} catch {
		return null;
	}
}

/** Only the settings whose emails the hub can send this person now: no switch for nothing. */
function emailSettingsOpen(roles: App.Locals['roles'], onChoir = false): EmailSetting[] {
	const out: EmailSetting[] = [];
	if (env.MAIL_FRIDAY === 'on' || env.MAIL_SPECIAL === 'on') out.push('sunday');
	if (env.MAIL_ROTA === 'on' || env.MAIL_COVER === 'on') out.push('rota');
	if (
		env.MAIL_WEEK === 'on' ||
		env.MAIL_DATES === 'on' ||
		env.MAIL_AWAY === 'on' ||
		(env.CREATIVE_EMAILS === 'on' && can(roles, 'shoots.read'))
	)
		out.push('week');
	// Team news starts with a leader's tick, so it needs no switch: only a sender.
	if (kindOnUnlessOff(env, env.MAIL_NEWS)) out.push('news');
	if (env.MAIL_ACADEMY === 'on') out.push('academy');
	if (env.MAIL_MEETINGS === 'on') out.push('meetings');
	if (env.MAIL_GEAR === 'on') out.push('gear');
	if (env.MAIL_SHOOTS === 'on' && can(roles, 'shoots.read')) out.push('shoots');
	if (env.MAIL_EVENTS === 'on') out.push('events');
	if (env.BAND_EMAILS === 'on' && can(roles, 'band.read')) out.push('band');
	// The choir list has no role: only someone a worship leader put on it gets this setting.
	if (env.BAND_EMAILS === 'on' && onChoir) out.push('choir');
	if (env.MAIL_DIGEST === 'on') out.push('digest');
	if (
		(env.CREATIVE_EMAILS === 'on' && can(roles, 'shoots.manage')) ||
		(env.BAND_EMAILS === 'on' && can(roles, 'band.manage')) ||
		(env.MAIL_LEADERS === 'on' && can(roles, 'rota.read', 'av'))
	)
		out.push('leaders');
	return out;
}

export const load: PageServerLoad = async ({ locals, url, request }) => {
	requireRole(locals, 'guest', url);
	const onRota = can(locals.roles, 'team.enter');
	// Off the rota the key is guest:<sign-in id>: never their typed name (personKey).
	const person = personKey(locals);
	const rota = onRota ? locals.rota! : person;
	const userId = locals.user?.id ?? '';
	// A feed is worth offering off the rota only to someone on the band (their seats are all it has).
	const feed = onRota || (can(locals.roles, 'band.read') && (await isBandMember(env.DB, person)));
	// One step (docs/PERFORMANCE.md): every read starts now; the device list chains onto the
	// session id it marks as "this device" instead of waiting for the rest.
	const [links, firstRun, devices, passkeys, notices, push, pushDevices, shootReminders] =
		await Promise.all([
			feed ? feedLinks(env, env.DB, rota, url) : null,
			onRota
				? firstRunFor(env.DB, rota).catch(() => ({ done: [], dismissed: false }))
				: { done: [], dismissed: true },
			userId
				? currentSessionId(url.origin, request.headers).then((current) =>
						listDevices(env.DB, userId, current).catch(() => [])
					)
				: [],
			// Ids only: the row says how many there are and can remove them. None on a shared computer.
			userId && !locals.shared
				? env.DB.prepare(`SELECT id FROM passkey WHERE userId = ?`)
						.bind(userId)
						.all<{ id: string }>()
						.then((r) => r.results.map((x) => x.id))
						.catch(() => [])
				: [],
			noticePrefs(env.DB, person),
			pushStatus(env.DB, env, person),
			devicesFor(env.DB, person),
			// The shoot reminders switch (docs/SHOOT-DAY-PLAN.md part 7): only for people who can hold a spot.
			can(locals.roles, 'shoots.read') ? shootRemindersOn(env.DB, person) : null
		]);
	const onChoir = env.BAND_EMAILS === 'on' && (await isOnChoir(env.DB, person));
	// The member emails are keyed by the Roster name: none for someone off the rota.
	const open = onRota ? emailSettingsOpen(locals.roles, onChoir) : [];
	const [chosen, held] = open.length
		? await Promise.all([
				choicesFor(env.DB, rota),
				holdKeys(env.DB, rota).then((keys) => holdsOf(env.DB, keys))
			])
		: [null, new Set<string>()];
	return {
		emails: open.map((id) => ({
			id,
			label: EMAIL_SETTINGS[id].label,
			hint: EMAIL_SETTINGS[id].hint,
			value: chosen![id],
			// A leader turned it off for them (email-holds.ts): shown, not changeable here.
			held: held.has(HOLD_ALL) || held.has(id),
			options: EMAIL_SETTINGS[id].choices.map((c) => ({ value: c, label: CHOICE_WORDS[c] }))
		})),
		passkeys,
		links,
		// Only beside a feed: there is nothing to remind from without one.
		reminder: links ? await feedReminder(env.DB, rota) : false,
		devices,
		notices,
		shootReminders,
		push,
		pushDevices,
		shared: locals.shared,
		onRota,
		canNotices: can(locals.roles, 'notices.read'),
		setupShowing: onRota && showFirstRun(firstRun, !!links)
	};
};

export const actions: Actions = {
	signOutOthers: async ({ locals, url, request }) => {
		requireRole(locals, 'guest', url);
		const rota = personKey(locals);
		try {
			const current = await currentSessionId(url.origin, request.headers);
			await getAuth(url.origin).api.revokeOtherSessions({ headers: request.headers });
			if (current) await removeOtherSessions(env.DB, locals.user!.id, current);
		} catch {
			return fail(400, {
				message: 'That did not work. Sign out and in again on this device, then try once more.'
			});
		}
		await audit(env.DB, rota, 'signOutOtherDevices', {});
		return { message: 'Signed out of your other devices.' };
	},
	// Shoot reminders on or off for this person (D1, never localStorage); the person is the
	// signed-in rota name, never a form field.
	shootReminders: async ({ locals, url, request }) => {
		requireCan(locals, 'shoots.read', url);
		const on = (await request.formData()).get('shoot') === 'on';
		// The claim's key: the rota name, or guest:<sign-in id> off the rota (shoots page).
		await setShootReminders(env.DB, personKey(locals), on);
		return { message: on ? 'Shoot reminders are on.' : 'Shoot reminders are off.' };
	},
	// The evening-before reminder in their own calendar feed; keyed as the feed is, never a field.
	calendarReminder: async ({ locals, url, request }) => {
		requireRole(locals, 'guest', url);
		const rota = can(locals.roles, 'team.enter') ? locals.rota! : personKey(locals);
		const on = (await request.formData()).get('remind') === 'on';
		await setFeedReminder(env.DB, rota, on);
		return { message: on ? 'Calendar reminders are on.' : 'Calendar reminders are off.' };
	},
	// One email setting on or off, for the signed-in person only.
	email: async ({ locals, url, request }) => {
		const { rota } = requireCan(locals, 'team.enter', url);
		const f = await request.formData();
		const kind = f.get('kind');
		const onChoir = env.BAND_EMAILS === 'on' && (await isOnChoir(env.DB, personKey(locals)));
		if (!isEmailSetting(kind) || !emailSettingsOpen(locals.roles, onChoir).includes(kind))
			error(404, 'Not found');
		const choice = f.get('choice');
		if (!isChoiceFor(kind, choice)) error(400, 'Pick one of the choices.');
		await setChoice(env.DB, rota, kind, choice);
		return { message: `${EMAIL_SETTINGS[kind].label}: ${CHOICE_WORDS[choice].toLowerCase()}.` };
	},
	// Notification settings. "email" is a stored wish only: nothing reads it to send anything.
	notices: async ({ locals, url, request }) => {
		requireCan(locals, 'notices.read', url);
		const f = await request.formData();
		const prefs = defaultPrefs();
		for (const { id } of GROUPS)
			prefs[id] = {
				hub: f.has(`hub:${id}`),
				email: f.has(`email:${id}`),
				// A group with nothing to push has no switch: leave its stored wish on.
				push: !groupCanPush(id) || f.has(`push:${id}`)
			};
		await saveNoticePrefs(env.DB, personKey(locals), prefs);
		return { message: 'Notification settings saved.' };
	},
	// "Show everything" (docs/TEAMS-PLAN.md step 3): per person in D1, read only while the hub
	// setting teamFocus is on (a plain 404 while it is off). The person is personKey(locals).
	navFocus: async ({ locals, url, request }) => {
		requireRole(locals, 'guest', url);
		if (!(await teamFocusOnFor(env.DB))) error(404, 'Not found');
		const f = await request.formData();
		const everything = f.get('menu') === 'everything';
		await setShowEverything(env.DB, personKey(locals), everything);
		return {
			message: everything
				? 'The menu shows everything you may open.'
				: 'The menu now leads with your teams.'
		};
	},
	resetSetup: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'team.enter', url);
		await resetFirstRun(env.DB, rota);
		return { message: 'Get set up is back on My Schedule.' };
	}
};
