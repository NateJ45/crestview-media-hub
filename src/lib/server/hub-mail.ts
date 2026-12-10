// The emails the hub can send itself (docs/CREATIVE-SPLIT-PLAN.md step 4, docs/REFERENCE.md "Hub
// mail"): the sign-in email and the "Try a Sunday" enquiry to the picked team's leads. Each is
// sent whenever the hub has a sender (mail.ts); the Sheet's script no longer sends anything. Builders are pure; the one read is
// `enquiryRecipients`. Never logs an address, a code or a body.
import { isBareEmail } from '#lib/contact-link.js';
import { parseCoordinators, parseEmails } from './access.js';
import { getMeta, listPeople } from './db.js';
import {
	ENQUIRY_JOB_WORDS,
	enquiryIsBand,
	enquiryJobLine,
	enquiryTeams,
	type SavedEnquiry
} from './enquiries.js';
import type { Mail } from './mail.js';
import {
	button,
	caption,
	codeBox,
	details,
	divider,
	eyebrow,
	fineprint,
	layout,
	para,
	quote,
	TEAM_NAME,
	title,
	type MailBlock
} from './email-kit.js';

const oneLine = (s: string) => s.replace(/[\r\n]+/g, ' ').trim();

const originOf = (url: string) => {
	try {
		return new URL(url).origin;
	} catch {
		return '';
	}
};

/** The one sign-in email: the code and the link together (as the script's sendSignIn), drawn
 *  with the hub's email look (email-kit.ts). The code leads the subject and the preview line, so
 *  a phone shows it in the notification. A linked child's sign-in goes to the guardian, saying
 *  who is signing in. */
export function signInMail(i: {
	to: string;
	url: string;
	code?: string;
	child?: string;
	/** The reader's first name, only when the address is on the Roster (auth.ts already decided
	 *  the email goes out at all, so it reveals nothing to whoever typed the address). */
	name?: string;
	/** auth.ts LINK_SECONDS and CODE_SECONDS, passed in so this file stays free of Better Auth. */
	linkSeconds: number;
	codeSeconds: number;
}): Mail {
	const child = i.child ? oneLine(i.child) : '';
	const minutes = Math.round(i.linkSeconds / 60);
	const codeMinutes = Math.round(i.codeSeconds / 60);
	const subject = child
		? `${child} is signing in to the Crestview Media & Worship hub`
		: i.code
			? `${i.code} is your Crestview hub code`
			: 'Sign in to the Crestview Media & Worship hub';
	const preheader = i.code
		? `Your code is ${i.code}. It works once, for ${codeMinutes} minutes.`
		: `The link works for ${minutes} minutes.`;
	const hello = !child && i.name ? oneLine(i.name) : '';
	const blocks: MailBlock[] = [
		eyebrow(child ? 'Guardian sign-in' : 'Sign in'),
		title(child ? `${child} is signing in` : 'Your sign-in code'),
		para(
			child
				? `${child} asked to sign in to the Crestview Media & Worship hub. If that is right, give them this code, or open the button on their device.`
				: `${hello ? `Hello ${hello}, type` : 'Type'} this code on the sign-in screen to open the Crestview Media & Worship hub.`
		),
		...(i.code
			? [
					codeBox(i.code),
					caption(`It works once, for ${codeMinutes} minutes.`, { center: true }),
					divider('or')
				]
			: []),
		button(child ? `Sign ${child} in` : 'Sign in on this device', i.url),
		caption(`The button works for ${minutes} minutes, on the phone or computer you open it on.`),
		fineprint(
			child
				? "Didn't expect this? You can ignore it: nobody gets in without this code or button."
				: "Didn't ask to sign in? You can ignore this email: nobody gets in without this code or button."
		)
	];
	const { html, text } = layout({
		subject,
		preheader,
		origin: originOf(i.url),
		blocks,
		action: { url: i.url, name: child ? `Sign ${child} in` : 'Sign in' },
		footNote: child
			? `You get this as ${child}'s guardian on the hub.`
			: 'You get this because someone asked to sign in with this address.'
	});
	return { to: i.to, subject, text, html, tag: 'sign-in', fromName: TEAM_NAME };
}

/** The enquiry email for one lead. Leaders only: the name, contact and question as typed. */
export function enquiryMail(saved: SavedEnquiry, to: string, origin: string): Mail {
	const teams = enquiryTeams(saved);
	const band = enquiryIsBand(saved);
	const team = band
		? 'worship band'
		: teams.length === 1 && teams[0] === 'creative'
			? 'Creative team'
			: 'AV Team';
	const jobs = enquiryJobLine({ job: saved.job, jobs: saved.jobs, sunday: saved.sunday });
	const what = jobs || ENQUIRY_JOB_WORDS[saved.job];
	const name = oneLine(saved.name);
	const subject = oneLine(`Try a Sunday: ${name} (${what})`).slice(0, 150);
	const board = origin
		? `${origin}${band ? '/admin/worship/band/enquiries' : '/admin/enquiries'}`
		: '';
	const blocks: MailBlock[] = [
		eyebrow('Try a Sunday'),
		title(`${name} would like to try a Sunday`),
		para(
			band
				? 'Someone filled in the band sign-up on the "Try a Sunday" form.'
				: `Someone filled in the "Try a Sunday" form for the Crestview ${team}.`
		),
		details([
			['Name', name],
			['Contact', oneLine(saved.contact)],
			['Would like to try', what]
		]),
		...(saved.question ? [quote('They asked', saved.question.trim())] : []),
		...(board ? [button('Open the enquiries board', board)] : []),
		fineprint(
			'Move it along on the board once you have been in touch, so the other leaders can see.'
		)
	];
	const { html, text } = layout({
		subject,
		preheader: `${name} would like to try ${what}.`,
		origin,
		blocks,
		...(board ? { action: { url: board, name: 'Open the board' } } : {}),
		footNote: `You get this as a leader of the ${team}.`
	});
	return { to, subject, text, html, tag: 'enquiry', fromName: TEAM_NAME };
}

/**
 * Who hears about an enquiry (decision 12): an AV job goes to the AV leads (Setup C10, their
 * Roster addresses), Photo or Video to the Creative leads (stored `creative` lead rows and the old
 * `creativeLead` grant, whoever holds them, an admin or the Media head included), "Not sure yet"
 * to both. Lower-case, each once. Empty = the caller lets the script send it as before. Never
 * throws (an error reads as empty, so the script path runs).
 */
export async function enquiryRecipients(
	db: D1Database,
	saved: SavedEnquiry,
	adminEmails?: string | null
): Promise<string[]> {
	try {
		const teams = enquiryTeams(saved);
		const band = enquiryIsBand(saved);
		const [people, meta] = await Promise.all([listPeople(db), getMeta(db)]);
		const byRota = new Map(people.map((p) => [p.rota.trim().toLowerCase(), p.email.trim()]));
		const out = new Set<string>();
		const add = (address: string | undefined) => {
			const a = (address ?? '').trim().toLowerCase();
			if (a && isBareEmail(a)) out.add(a);
		};
		// A band job goes to the worship leads (stored `worship` lead rows) and the admins, never to
		// the AV coordinators (and never `worship` in LEADER_TEAMS: it would hand them the AV rows).
		if (band) {
			const { results } = await db
				.prepare(
					`SELECT subject, kind FROM team_members
					 WHERE team = 'worship' AND level = 'lead' AND revoked_at IS NULL`
				)
				.all<{ subject: string; kind: 'rota' | 'email' }>();
			for (const r of results)
				add(r.kind === 'email' ? r.subject : byRota.get(r.subject.trim().toLowerCase()));
			for (const a of parseEmails(adminEmails)) add(a);
		}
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

/**
 * The first name of the Roster row with this address, for the sign-in email's "Hello". Empty for
 * anyone off the Roster (a grant, an admin). The email only goes out to an address auth.ts already
 * admitted, so the greeting tells nobody anything new. Never throws.
 */
export async function rosterFirstName(db: D1Database, email: string): Promise<string> {
	try {
		const row = await db
			.prepare(`SELECT rota FROM people WHERE lower(trim(email)) = ? LIMIT 1`)
			.bind(email.trim().toLowerCase())
			.first<{ rota: string }>();
		const first = (row?.rota ?? '').trim().split(/\s+/)[0] ?? '';
		return /^[\p{L}][\p{L}'-]{0,29}$/u.test(first) ? first : '';
	} catch {
		return '';
	}
}
