import { env } from 'cloudflare:workers';
import { audit, todayIso } from '#lib/server/db.js';
import { loadEmailPreview } from '#lib/server/email-preview-data.js';
import { requireCan } from '#lib/server/guards.js';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { EMAIL_CONTROLS, switchOn, type ControlKey } from '#lib/email-controls.js';
import { controlSample } from '#lib/server/email-control-samples.js';
import { readControls, shareWords } from '#lib/server/email-controls.js';
import { readShare, SHARE_SLUG } from '#lib/email-share.js';
import { EMAIL_TEMPLATE_KIND } from '#lib/email-templates.js';
import { createDocument, getBySlug, publish, saveDraft } from '#lib/server/documents.js';
import { isBareEmail } from '#lib/contact-link.js';
import { SAMPLE_KINDS, sampleMail } from '#lib/server/email-samples.js';
import { mailTransport, sendMail, withBanner } from '#lib/server/mail.js';
import { publicOrigin } from '#lib/server/origin.js';
import { listExtra, saveExtra } from '#lib/server/mail-extra.js';
import { LIMITS, hit, limitKey } from '#lib/server/signin-limits.js';
import type { Actions, PageServerLoad } from './$types';

// The admin layout guards this page (coordinators only) before this load runs. Previews only:
// nothing in the load sends an email (the one action below sends test copies to the leader).
export const load: PageServerLoad = async ({ url, locals, depends }) => {
	requireCan(locals, 'emails.edit', url);
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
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
};

// "Send me a test of each" (docs/REFERENCE.md "Hub mail"): every hub email,
// drawn with placeholder data (email-samples.ts), to the signed-in leader's OWN address only: never
// a form field, never anyone else. Subjects say [TEST]. A few an hour; the audit keeps counts only.
const keyOfSample = new Map(
	Object.entries(EMAIL_CONTROLS).map(([key, c]) => [c.sample, key as ControlKey])
);

export const actions: Actions = {
	/** The invite band's words and on/off: saved and live in one step, with history. */
	share: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'emails.manage', url);
		const f = await request.formData();
		const meta = readShare({
			on: f.get('on') === '1',
			heading: f.get('heading'),
			line: f.get('line'),
			button: f.get('button')
		});
		const content = { title: 'Invite block', body: '', meta: { ...meta } };
		let doc = await getBySlug(env.DB, EMAIL_TEMPLATE_KIND, SHARE_SLUG);
		if (!doc) {
			const made = await createDocument(
				env.DB,
				{ ...content, kind: EMAIL_TEMPLATE_KIND, slug: SHARE_SLUG },
				rota
			);
			if (!made.ok) return fail(400, { share: 'That did not save. Try again.' });
			doc = made.doc;
		}
		const saved = await saveDraft(env.DB, doc.id, content, rota);
		const live = saved.ok ? await publish(env.DB, doc.id, rota) : saved;
		if (!live.ok) return fail(400, { share: 'That did not save. Try again.' });
		await audit(env.DB, rota, 'emails:invite', { on: meta.on });
		return { share: 'Saved. The next emails use it.' };
	},
	extra: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'emails.manage', url);
		const form = await request.formData();
		const saved = await saveExtra(env.DB, String(form.get('addresses') ?? ''));
		if (!saved.ok) return fail(400, { extra: saved.message });
		await audit(env.DB, rota, 'emails:extra', { count: saved.count });
		return { extra: 'Saved.' };
	},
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
