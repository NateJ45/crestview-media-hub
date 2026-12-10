// Settings (/my/settings): appearance and text size (the shared ThemeChoice and TextSizeChoice),
// the calendar feed, the devices this person is signed in on with "Sign out other devices", and
// "Show Get set up again", the passkey row. Gated like the team area (team.enter); the person is always
// locals.rota and locals.user, never a form field.
import { error, fail } from '@sveltejs/kit';
import {
	EMAIL_SETTINGS,
	isEmailSetting,
	isChoiceFor,
	CHOICE_WORDS,
	type EmailSetting
} from '#lib/email-settings.js';
import { choicesFor, setChoice } from '#lib/server/mail-optout.js';
import { kindOnUnlessOff } from '#lib/server/member-mail.js';
import { env } from 'cloudflare:workers';
import { getAuth } from '#lib/server/auth-instance.js';
import { feedLinks } from '#lib/server/calendar-feed.js';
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
import { requireCan } from '#lib/server/guards.js';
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
	const { rota } = requireCan(locals, 'team.enter', url);
	const userId = locals.user?.id ?? '';
	const person = personKey(locals);
	// One step (docs/PERFORMANCE.md): every read starts now; the device list chains onto the
	// session id it marks as "this device" instead of waiting for the rest.
	const [links, firstRun, devices, passkeys, notices, push, pushDevices, shootReminders] =
		await Promise.all([
			feedLinks(env, env.DB, rota, url),
			firstRunFor(env.DB, rota).catch(() => ({ done: [], dismissed: false })),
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
			can(locals.roles, 'shoots.read') ? shootRemindersOn(env.DB, rota) : null
		]);
	const onChoir = env.BAND_EMAILS === 'on' && (await isOnChoir(env.DB, person));
	const open = emailSettingsOpen(locals.roles, onChoir);
	const chosen = open.length ? await choicesFor(env.DB, rota) : null;
	return {
		emails: open.map((id) => ({
			id,
			label: EMAIL_SETTINGS[id].label,
			hint: EMAIL_SETTINGS[id].hint,
			value: chosen![id],
			options: EMAIL_SETTINGS[id].choices.map((c) => ({ value: c, label: CHOICE_WORDS[c] }))
		})),
		passkeys,
		links,
		devices,
		notices,
		shootReminders,
		push,
		pushDevices,
		shared: locals.shared,
		setupShowing: showFirstRun(firstRun, !!links)
	};
};

export const actions: Actions = {
	signOutOthers: async ({ locals, url, request }) => {
		const { rota } = requireCan(locals, 'team.enter', url);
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
		const { rota } = requireCan(locals, 'shoots.read', url);
		const on = (await request.formData()).get('shoot') === 'on';
		await setShootReminders(env.DB, rota, on);
		return { message: on ? 'Shoot reminders are on.' : 'Shoot reminders are off.' };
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
		requireCan(locals, 'team.enter', url);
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
		return { message: 'Get set up is back on My Sundays.' };
	}
};
