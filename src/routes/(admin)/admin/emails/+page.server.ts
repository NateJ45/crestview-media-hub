import { env } from 'cloudflare:workers';
import { audit, todayIso } from '#lib/server/db.js';
import { loadEmailPreview } from '#lib/server/email-preview-data.js';
import { requireCan } from '#lib/server/guards.js';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { EMAIL_CONTROLS, type ControlKey } from '#lib/email-controls.js';
import { controlSample } from '#lib/server/email-control-samples.js';
import { readControls } from '#lib/server/email-controls.js';
import { isBareEmail } from '#lib/contact-link.js';
import { SAMPLE_KINDS, sampleMail } from '#lib/server/email-samples.js';
import { mailTransport, sendMail, withBanner } from '#lib/server/mail.js';
import { publicOrigin } from '#lib/server/origin.js';
import { LIMITS, hit, limitKey } from '#lib/server/signin-limits.js';
import type { Actions, PageServerLoad } from './$types';

// The admin layout guards this page (coordinators only) before this load runs. Previews only:
// nothing in the load sends an email (the one action below sends test copies to the leader).
export const load: PageServerLoad = async ({ url, locals, depends }) => {
	requireCan(locals, 'emails.edit', url);
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	const [preview, controls] = await Promise.all([
		loadEmailPreview(env.DB, env, {
			viewerRota: locals.rota,
			person: url.searchParams.get('person'),
			kind: url.searchParams.get('email'),
			today: todayIso(),
			url
		}),
		readControls(env.DB)
	]);
	const emails = Object.entries(EMAIL_CONTROLS).map(([key, c]) => ({
		key,
		label: c.label,
		group: c.group,
		state: !c.secrets.length
			? 'Sheet'
			: !c.secrets.some((s) => (env as unknown as Record<string, string>)[s] === 'on')
				? 'Not switched on'
				: controls[key as ControlKey].enabled
					? 'On'
					: 'Off'
	}));
	return { ...preview, emails, mayManage: can(locals.roles ?? [], 'emails.manage') };
};

// "Send me a test of each" (docs/REFERENCE.md "Hub mail"): every hub email,
// drawn with placeholder data (email-samples.ts), to the signed-in leader's OWN address only: never
// a form field, never anyone else. Subjects say [TEST]. A few an hour; the audit keeps counts only.
const keyOfSample = new Map(
	Object.entries(EMAIL_CONTROLS).map(([key, c]) => [c.sample, key as ControlKey])
);

export const actions: Actions = {
	test: async ({ locals, url }) => {
		requireCan(locals, 'emails.edit', url);
		const to = (locals.user?.email ?? '').trim().toLowerCase();
		if (!isBareEmail(to))
			return fail(400, { test: 'Your sign-in has no email address to send to.' });
		if (!mailTransport(env)) return fail(409, { test: 'The hub has no mail sender switched on.' });
		if (!(await hit(env.DB, await limitKey('test-mail', to), LIMITS.testMailPerPerson)))
			return fail(429, { test: 'That is enough tests for this hour. Try again later.' });
		const origin = publicOrigin(env) || url.origin;
		let sent = 0;
		for (const kind of SAMPLE_KINDS) {
			// The mail service takes only a few a second.
			if (sent) await new Promise((r) => setTimeout(r, 600));
			const key = keyOfSample.get(kind);
			// The leaders' published words, where the email has them.
			const m = key ? await controlSample(env.DB, key, to, origin) : sampleMail(kind, to, origin);
			const res = await sendMail(env, {
				...m,
				subject: `[TEST] ${m.subject}`.slice(0, 150),
				html: withBanner(m.html, 'TEST: placeholder words, sent only to you.')
			});
			if (res.ok) sent++;
		}
		await audit(env.DB, locals.rota || 'app', 'emails:test', { sent, of: SAMPLE_KINDS.length });
		return { test: `Sent ${sent} of ${SAMPLE_KINDS.length} test emails to your own address.` };
	}
};
