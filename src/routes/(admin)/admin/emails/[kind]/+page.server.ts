// One email's controls (/admin/emails/<kind>): its subject, opening, closing and picture (a
// `documents` row, kind `email`, with drafts and history; the hub sends the published copy), whether
// it is on, when it goes, a test to yourself, and "Send now" where it has one. Layout guards do not
// cover form actions, so every action checks 'emails.manage' again.
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { isBareEmail } from '#lib/contact-link.js';
import {
	EMAIL_CONTROLS,
	MONTH_DAYS,
	WEEKDAYS,
	WEEKLY_DAYS,
	checkWords,
	controlOf,
	hourWords,
	hoursFor,
	isControlKey,
	readWords,
	tokensFor,
	type ControlKey,
	type Words
} from '#lib/email-controls.js';
import { EMAIL_FIXED, EMAIL_TEMPLATE_KIND, isEmailKind } from '#lib/email-templates.js';
import { audit, todayIso } from '#lib/server/db.js';
import {
	createDocument,
	DOC_LIMITS,
	DOC_PROBLEM_WORDS,
	getBySlug,
	listRevisions,
	publish,
	restore,
	saveDraft
} from '#lib/server/documents.js';
import { loadEmailPreview } from '#lib/server/email-preview-data.js';
import { controlSample } from '#lib/server/email-control-samples.js';
import { askSendNow, readControls, saveControl, sendNowState } from '#lib/server/email-controls.js';
import { libraryHero } from '#lib/server/email-hero.js';
import { requireCan } from '#lib/server/guards.js';
import { mailTransport, sendMail, withBanner } from '#lib/server/mail.js';
import { listMedia, mediaUrl } from '#lib/server/media.js';
import { publicOrigin } from '#lib/server/origin.js';
import { LIMITS, hit, limitKey } from '#lib/server/signin-limits.js';
import type { Actions, PageServerLoad } from './$types';

function keyOr404(raw: string): ControlKey {
	if (!isControlKey(raw)) error(404, 'There is no email with that name.');
	return raw;
}

/** The key, only when its words can be changed. */
function wordsKeyOr404(raw: string): ControlKey {
	const key = keyOr404(raw);
	if (!controlOf(key).words) error(404, 'The words of this email are fixed.');
	return key;
}

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

function readCopy(f: FormData): Words {
	return {
		subject: text(f, 'subject').replace(/\s+/g, ' ').trim(),
		intro: text(f, 'intro').replace(/\r\n?/g, '\n'),
		closing: text(f, 'closing').replace(/\r\n?/g, '\n'),
		hero: text(f, 'hero').trim()
	};
}

const vars = () => env as unknown as Record<string, string | undefined>;
/** The Worker secret: the master off. */
const secretOn = (key: ControlKey) =>
	!!mailTransport(env) && controlOf(key).secrets.some((s) => vars()[s] === 'on');

/** The preview: real rota data for the three rota emails, placeholder people for the rest. */
async function draw(
	key: ControlKey,
	url: URL,
	viewerRota: string | null,
	person: string | null,
	words: Words
) {
	if (isEmailKind(key))
		return loadEmailPreview(env.DB, env, {
			viewerRota,
			person,
			kind: key,
			today: todayIso(),
			url,
			copy: words
		});
	const mail = await controlSample(env.DB, key, 'preview@example.org', url.origin, words);
	return {
		preview: { subject: mail.subject, preheader: '', html: mail.html, text: mail.text },
		noEmail: null,
		linkNote: null,
		person: '',
		people: [] as string[],
		date: 'sample'
	};
}

const FIXED_PARTS = ['The heading and the details, filled in by the hub', 'The button'];

export const load: PageServerLoad = async ({ params, locals, url, depends }) => {
	requireCan(locals, 'emails.manage', url);
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	const key = keyOr404(params.kind);
	const control = EMAIL_CONTROLS[key];
	const doc = control.words ? await getBySlug(env.DB, EMAIL_TEMPLATE_KIND, key) : null;
	const copy = readWords(key, doc?.meta);
	const [preview, controls, again, media, revisions] = await Promise.all([
		draw(key, url, locals.rota, url.searchParams.get('person'), copy),
		readControls(env.DB),
		controlOf(key).sendNow ? sendNowState(env.DB, key) : null,
		control.words ? listMedia(env.DB, { filter: 'ready', kind: 'image' }) : [],
		doc ? listRevisions(env.DB, doc.id) : []
	]);
	const schedule = controlOf(key).schedule;
	return {
		kind: key,
		label: control.label,
		when: schedule
			? `${
					schedule.every === 'weekly'
						? WEEKDAYS[controls[key].day]
						: schedule.every === 'monthly'
							? `day ${controls[key].day} of the month`
							: 'daily'
				} from ${hourWords(controls[key].hour)}`
			: control.when,
		words: control.words,
		fixed: isEmailKind(key) ? EMAIL_FIXED[key] : FIXED_PARTS,
		tokens: tokensFor(key),
		copy,
		pictures: media.map((m) => ({
			ref: m.id,
			src: m.sizes.length ? mediaUrl(m.id, Math.min(...m.sizes)) : null,
			title: m.alt
		})),
		sending: {
			toggle: control.toggle,
			enabled: controls[key].enabled,
			secretOn: secretOn(key),
			bySheet: !control.secrets.length,
			every: schedule?.every ?? null,
			day: controls[key].day,
			hour: controls[key].hour,
			days: (schedule?.every === 'weekly' ? WEEKLY_DAYS : MONTH_DAYS).map((d) => ({
				value: String(d),
				label: schedule?.every === 'weekly' ? WEEKDAYS[d] : `Day ${d}`
			})),
			hours: hoursFor(key).map((h) => ({ value: String(h), label: hourWords(h) })),
			sendNow: again
		},
		doc: doc
			? {
					status: doc.status,
					hasChanges: doc.hasChanges,
					updatedAt: doc.updatedAt,
					updatedBy: doc.updatedBy,
					published: doc.published ? { at: doc.published.at, by: doc.published.by } : null
				}
			: null,
		revisions: revisions.slice(0, 30).map((r) => ({
			id: r.id,
			action: r.action,
			note: r.note,
			editedBy: r.editedBy,
			editedAt: r.editedAt
		})),
		preview
	};
};

export const actions: Actions = {
	/** The preview with the words on screen (not saved). Sends nothing. */
	preview: async ({ params, request, locals, url }) => {
		requireCan(locals, 'emails.manage', url);
		requireCan(locals, 'rota.read', url);
		const key = wordsKeyOr404(params.kind);
		const f = await request.formData();
		const copy = readCopy(f);
		const bad = checkWords(key, copy);
		const words = bad ? readWords(key, null) : copy;
		const p = await draw(key, url, locals.rota, text(f, 'person') || null, words);
		return { previewOnly: true, problem: bad, preview: p.preview, noEmail: p.noEmail };
	},

	/** Save the words; with publish=1, make them what the emails use straight after. */
	save: async ({ params, request, locals, url }) => {
		const { rota } = requireCan(locals, 'emails.manage', url);
		const kind = wordsKeyOr404(params.kind);
		const f = await request.formData();
		const values = {
			...readCopy(f),
			note: text(f, 'note').replace(/\s+/g, ' ').trim().slice(0, DOC_LIMITS.note)
		};
		const goLive = text(f, 'publish') === '1';
		const bad = checkWords(kind, values);
		if (bad) return fail(400, { ...bad, values });
		// Only a public-ready library picture may go out.
		if (values.hero && !(await libraryHero(env.DB, url.origin, values.hero)))
			return fail(400, { message: 'That picture cannot be used. Pick another one.', values });
		if (!values.note)
			return fail(400, { message: 'Say in a few words what you changed.', field: 'note', values });

		let doc = await getBySlug(env.DB, EMAIL_TEMPLATE_KIND, kind);
		let base = text(f, 'baseUpdatedAt');
		if (!doc) {
			const made = await createDocument(
				env.DB,
				{
					kind: EMAIL_TEMPLATE_KIND,
					slug: kind,
					title: EMAIL_CONTROLS[kind].label,
					body: '',
					meta: {}
				},
				rota
			);
			if (!made.ok) return fail(400, { message: DOC_PROBLEM_WORDS[made.problem], values });
			doc = made.doc;
			base = doc.updatedAt;
		}
		const r = await saveDraft(
			env.DB,
			doc.id,
			{
				title: EMAIL_CONTROLS[kind].label,
				body: '',
				meta: {
					subject: values.subject,
					intro: values.intro,
					closing: values.closing,
					hero: values.hero
				},
				note: values.note,
				expectedUpdatedAt: base || undefined
			},
			rota
		);
		if (!r.ok) {
			if (r.problem === 'conflict')
				return fail(409, {
					stale: true,
					message: `${doc.updatedBy || 'Someone'} changed these words while you were writing. Your text is kept below. Copy what you need, then reload.`,
					values
				});
			return fail(400, { message: DOC_PROBLEM_WORDS[r.problem], values });
		}
		if (goLive) {
			const p = await publish(env.DB, r.doc.id, rota, values.note);
			if (!p.ok) return fail(400, { message: DOC_PROBLEM_WORDS[p.problem], values });
			return { message: 'Published. The email uses these words now.', updatedAt: p.doc.updatedAt };
		}
		return {
			message: 'Saved as a draft. The email keeps the published words until you publish.',
			updatedAt: r.doc.updatedAt
		};
	},

	publish: async ({ params, locals, url }) => {
		const { rota } = requireCan(locals, 'emails.manage', url);
		const kind = wordsKeyOr404(params.kind);
		const doc = await getBySlug(env.DB, EMAIL_TEMPLATE_KIND, kind);
		if (!doc) return fail(404, { message: 'Save the words first.' });
		const p = await publish(env.DB, doc.id, rota);
		if (!p.ok) return fail(400, { message: DOC_PROBLEM_WORDS[p.problem] });
		return { message: 'Published. The email uses these words now.', updatedAt: p.doc.updatedAt };
	},

	restore: async ({ params, request, locals, url }) => {
		const { rota } = requireCan(locals, 'emails.manage', url);
		const kind = wordsKeyOr404(params.kind);
		const doc = await getBySlug(env.DB, EMAIL_TEMPLATE_KIND, kind);
		if (!doc) return fail(404, { message: 'There is nothing to bring back yet.' });
		const id = Number(text(await request.formData(), 'revision'));
		if (!Number.isInteger(id)) return fail(400, { message: 'Pick a version to bring back.' });
		const r = await restore(env.DB, doc.id, id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return {
			message: 'Those words are back as a draft. Publish them when they look right.',
			updatedAt: r.doc.updatedAt,
			restored: true
		};
	},

	/** On or off, and the day and time. Applies at once; the pull reads it. */
	sending: async ({ params, request, locals, url }) => {
		const { rota } = requireCan(locals, 'emails.manage', url);
		const key = keyOr404(params.kind);
		const control = controlOf(key);
		if (!control.toggle) return fail(400, { sendingNote: 'This email is always on.' });
		const f = await request.formData();
		const current = (await readControls(env.DB))[key];
		const next = {
			enabled: text(f, 'enabled') === 'on',
			day: control.schedule ? Number(text(f, 'day') || current.day) : current.day,
			hour: control.schedule ? Number(text(f, 'hour') || current.hour) : current.hour
		};
		const every = control.schedule?.every;
		if (
			(every === 'weekly' && !WEEKLY_DAYS.includes(next.day)) ||
			(every === 'monthly' && !MONTH_DAYS.includes(next.day)) ||
			(every && !hoursFor(key).includes(next.hour))
		)
			return fail(400, { sendingNote: 'Pick a day and time from the lists.' });
		await saveControl(env.DB, key, next);
		await audit(env.DB, rota || 'app', 'emails:control', { kind: key, ...next });
		return { sendingNote: next.enabled ? 'Saved.' : 'Saved. This email is off.' };
	},

	/** One [TEST] copy, with the saved words, to the signed-in leader's own address only. */
	test: async ({ params, locals, url }) => {
		const { rota } = requireCan(locals, 'emails.manage', url);
		const key = keyOr404(params.kind);
		const to = (locals.user?.email ?? '').trim().toLowerCase();
		if (!isBareEmail(to))
			return fail(400, { sendingNote: 'Your sign-in has no email address to send to.' });
		if (!mailTransport(env))
			return fail(409, { sendingNote: 'The hub has no mail sender switched on.' });
		if (!(await hit(env.DB, await limitKey('test-one-mail', to), LIMITS.testOnePerPerson)))
			return fail(429, { sendingNote: 'That is enough tests for this hour. Try again later.' });
		const doc = await getBySlug(env.DB, EMAIL_TEMPLATE_KIND, key);
		const m = await controlSample(
			env.DB,
			key,
			to,
			publicOrigin(env) || url.origin,
			controlOf(key).words ? readWords(key, doc?.meta) : null
		);
		const res = await sendMail(env, {
			...m,
			subject: `[TEST] ${m.subject}`.slice(0, 150),
			html: withBanner(m.html, 'TEST: placeholder words, sent only to you.')
		});
		await audit(env.DB, rota || 'app', 'emails:test-one', { kind: key, sent: res.ok ? 1 : 0 });
		return res.ok
			? { sendingNote: 'Test sent to your own address.' }
			: fail(502, { sendingNote: 'The test did not send.' });
	},

	/** Records the ask; the 5-minute pull sends it. Once in 12 hours for each email. */
	sendNow: async ({ params, locals, url }) => {
		const { rota } = requireCan(locals, 'emails.manage', url);
		const key = keyOr404(params.kind);
		if (!controlOf(key).sendNow) error(404, 'This email has no Send now.');
		if (!secretOn(key) || !(await readControls(env.DB))[key].enabled)
			return fail(409, { sendingNote: 'This email is not switched on, so nothing can be sent.' });
		const id = await askSendNow(env.DB, key);
		if (!id) return fail(429, { sendingNote: 'It was sent from here in the last 12 hours.' });
		await audit(env.DB, rota || 'app', 'emails:send-now', { kind: key, id });
		return { sendingNote: 'On its way. It goes out in the next few minutes.' };
	}
};
