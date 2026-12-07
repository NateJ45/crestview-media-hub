// The emails the hub can send itself (docs/CREATIVE-SPLIT-PLAN.md step 4, docs/REFERENCE.md "Hub
// mail"): the sign-in email and the "Try a Sunday" enquiry to the picked team's leads. Each is
// behind its own switch (MAIL_SIGNIN, MAIL_ENQUIRY, exactly `on`) AND a configured sender
// (mail.ts); otherwise the script sends it exactly as before. Builders are pure; the one read is
// `enquiryRecipients`. Never logs an address, a code or a body.
import { isBareEmail } from '#lib/contact-link.js';
import { parseCoordinators } from './access.js';
import { getMeta, listPeople } from './db.js';
import { ENQUIRY_JOB_WORDS, enquiryJobLine, enquiryTeams, type SavedEnquiry } from './enquiries.js';
import type { Mail } from './mail.js';

const esc = (s: string) =>
	s
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');

const oneLine = (s: string) => s.replace(/[\r\n]+/g, ' ').trim();

const page = (paragraphs: string[]) =>
	`<div style="font-family:Geist,Arial,sans-serif;font-size:16px;line-height:1.5;color:#1b1b1b">` +
	paragraphs.join('') +
	`</div>`;

/** The one sign-in email: the link and the code together (as the script's sendSignIn). A linked
 *  child's sign-in goes to the guardian, saying who is signing in. */
export function signInMail(i: {
	to: string;
	url: string;
	code?: string;
	child?: string;
	/** auth.ts LINK_SECONDS and CODE_SECONDS, passed in so this file stays free of Better Auth. */
	linkSeconds: number;
	codeSeconds: number;
}): Mail {
	const who = i.child ? `${oneLine(i.child)} is signing in` : 'Sign in';
	const minutes = Math.round(i.linkSeconds / 60);
	const codeMinutes = Math.round(i.codeSeconds / 60);
	const subject = `${who} to the Crestview Media hub`;
	const text = [
		i.child
			? `${oneLine(i.child)} asked to sign in to the Crestview Media hub. If that is right, open this link on their device:`
			: 'Open this link to sign in to the Crestview Media hub:',
		i.url,
		`The link works for ${minutes} minutes.`,
		...(i.code
			? [
					`Or type this code on the sign-in screen: ${i.code} (it works for ${codeMinutes} minutes).`
				]
			: []),
		"If you didn't ask to sign in, you can ignore this email."
	].join('\n\n');
	const html = page([
		`<p>${esc(
			i.child
				? `${oneLine(i.child)} asked to sign in to the Crestview Media hub. If that is right, open this link on their device:`
				: 'Open this link to sign in to the Crestview Media hub:'
		)}</p>`,
		`<p><a href="${esc(i.url)}">Sign in to the hub</a></p>`,
		`<p>The link works for ${minutes} minutes.</p>`,
		...(i.code
			? [
					`<p>Or type this code on the sign-in screen (it works for ${codeMinutes} minutes):</p>`,
					`<p style="font-size:24px;letter-spacing:4px;font-weight:600">${esc(i.code)}</p>`
				]
			: []),
		`<p style="color:#555">If you didn't ask to sign in, you can ignore this email.</p>`
	]);
	return { to: i.to, subject, text, html };
}

/** The enquiry email for one lead. Leaders only: the name, contact and question as typed. */
export function enquiryMail(saved: SavedEnquiry, to: string, origin: string): Mail {
	const teams = enquiryTeams(saved);
	const team = teams.length === 1 && teams[0] === 'creative' ? 'Creative team' : 'Media Team';
	const jobs = enquiryJobLine({ job: saved.job, jobs: saved.jobs, sunday: saved.sunday });
	const name = oneLine(saved.name);
	const subject = oneLine(`Try a Sunday: ${name} (${jobs || ENQUIRY_JOB_WORDS[saved.job]})`).slice(
		0,
		150
	);
	const board = origin ? `${origin}/admin/enquiries` : '';
	const rows: [string, string][] = [
		['Name', name],
		['Contact', oneLine(saved.contact)],
		['Would like to try', jobs],
		...(saved.question ? ([['They asked', saved.question.trim()]] as [string, string][]) : [])
	];
	const text = [
		`Someone would like to try a Sunday with the Crestview Media ${team}.`,
		rows.map(([k, v]) => `${k}: ${v}`).join('\n'),
		...(board ? [`Move it along on the enquiries board: ${board}`] : [])
	].join('\n\n');
	const html = page([
		`<p>${esc(`Someone would like to try a Sunday with the Crestview Media ${team}.`)}</p>`,
		`<table style="border-collapse:collapse">${rows
			.map(
				([k, v]) =>
					`<tr><td style="padding:4px 12px 4px 0;color:#555;vertical-align:top">${esc(k)}</td>` +
					`<td style="padding:4px 0;white-space:pre-wrap">${esc(v)}</td></tr>`
			)
			.join('')}</table>`,
		...(board ? [`<p><a href="${esc(board)}">Open the enquiries board</a></p>`] : [])
	]);
	return { to, subject, text, html };
}

/**
 * Who hears about an enquiry (decision 12): an AV job goes to the AV leads (Setup C10, their
 * Roster addresses), Photo or Video to the Creative leads (stored `creative` lead rows and the old
 * `creativeLead` grant, whoever holds them, an admin or the Media head included), "Not sure yet"
 * to both. Lower-case, each once. Empty = the caller lets the script send it as before. Never
 * throws (an error reads as empty, so the script path runs).
 */
export async function enquiryRecipients(db: D1Database, saved: SavedEnquiry): Promise<string[]> {
	try {
		const teams = enquiryTeams(saved);
		const [people, meta] = await Promise.all([listPeople(db), getMeta(db)]);
		const byRota = new Map(people.map((p) => [p.rota.trim().toLowerCase(), p.email.trim()]));
		const out = new Set<string>();
		const add = (address: string | undefined) => {
			const a = (address ?? '').trim().toLowerCase();
			if (a && isBareEmail(a)) out.add(a);
		};
		if (teams.includes('av'))
			for (const rota of parseCoordinators(meta?.setup?.coordinators)) add(byRota.get(rota));
		if (teams.includes('creative')) {
			const [members, grants] = await Promise.all([
				db
					.prepare(
						`SELECT subject, kind FROM team_members
						 WHERE team = 'creative' AND level = 'lead' AND revoked_at IS NULL`
					)
					.all<{ subject: string; kind: 'rota' | 'email' }>(),
				db
					.prepare(
						`SELECT subject, kind FROM role_grants WHERE role = 'creativeLead' AND revoked_at IS NULL`
					)
					.all<{ subject: string; kind: 'rota' | 'email' }>()
			]);
			for (const r of [...members.results, ...grants.results])
				add(r.kind === 'email' ? r.subject : byRota.get(r.subject.trim().toLowerCase()));
		}
		return [...out];
	} catch (e) {
		console.error('[mail] enquiry recipients not read', (e as Error).name);
		return [];
	}
}
