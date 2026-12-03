// Invitations on home ("Try something new", docs/TEAMS-PLAN.md module 8). Pure. The keys are the
// six jobs (their words are the job wording, `documents` kind `job`) and `social` (Social is part
// of Creative; its words are a `documents` kind `invite` row with a code default). Any key may
// also have an `invite` row that says "Looking for people" and overrides one short line. Worship
// and Youth are never invited to: they are not keys here, so nothing can name them.
import type { JobKey } from '#lib/content/hub.js';
import { JOB_KEYS_ALL, jobName, type JobWording } from '#lib/job-wording.js';
import type { ServiceSlotKey } from '#lib/rota-types.js';

export const INVITE_KIND = 'invite';

/** The six jobs, then Social. */
export const INVITE_KEYS = [...JOB_KEYS_ALL, 'social'] as const;
export type InviteKey = (typeof INVITE_KEYS)[number];

export const isInviteKey = (v: unknown): v is InviteKey => INVITE_KEYS.includes(v as InviteKey);

/** Which team an invitation belongs to (plain words on the card are the job's own). */
export const inviteTeam = (key: InviteKey): 'av' | 'creative' =>
	key === 'photo' || key === 'video' || key === 'social' ? 'creative' : 'av';

/** The Training tab column for each job (the Sheet's names: camera, pro). */
export const TRAINING_COLUMN: Record<
	JobKey,
	'sound' | 'pro' | 'stream' | 'camera' | 'photo' | 'video'
> = {
	sound: 'sound',
	pp: 'pro',
	stream: 'stream',
	cam: 'camera',
	photo: 'photo',
	video: 'video'
};

/**
 * The schedule slots that can be open for each job. Photo and Video are whole-Sunday slots where
 * an empty cell is nobody doing it, never "needed" (contract 1.7), so they are never counted and
 * a coordinator's "Looking for people" flag is how they become short. Social has no slot.
 */
export const OPEN_SLOTS: Partial<Record<InviteKey, readonly ServiceSlotKey[]>> = {
	sound: ['tradSound', 'contSound'],
	pp: ['tradPro', 'contPro'],
	stream: ['tradStream'],
	cam: ['tradCamera']
};

/** Every slot a person may hold for each job (to know they already do it). */
export const HELD_SLOTS: Record<JobKey, readonly string[]> = {
	sound: ['tradSound', 'contSound'],
	pp: ['tradPro', 'contPro'],
	stream: ['tradStream'],
	cam: ['tradCamera'],
	photo: ['photo'],
	video: ['video']
};

/** How far ahead "open" looks. */
export const OPEN_WEEKS = 8;
/** "Not now" hides an invitation this long. */
export const NOT_NOW_WEEKS = 12;
/** A newcomer is left alone for this long after their first Sunday. */
export const NEWCOMER_QUIET_DAYS = 14;
/** After "I'm interested" the card stays (with its thanks and "Take it back") this long. */
export const INTERESTED_SHOW_DAYS = 14;

export const INVITE_FIELDS = ['text', 'time', 'need', 'why', 'learn', 'open'] as const;
export type InviteField = (typeof INVITE_FIELDS)[number];
export type InviteWords = Record<InviteField, string> & { name: string };

export const INVITE_FIELD_INFO: { key: InviteField; label: string; hint: string; max: number }[] = [
	{ key: 'text', label: 'What it is', hint: 'One or two plain sentences.', max: 300 },
	{ key: 'time', label: 'The time it asks', hint: 'The honest ask.', max: 160 },
	{ key: 'need', label: 'What you need', hint: 'A line that takes the worry out.', max: 200 },
	{ key: 'why', label: 'Why it helps', hint: 'Who it helps and how.', max: 240 },
	{ key: 'learn', label: 'What you learn', hint: 'One line.', max: 200 },
	{
		key: 'open',
		label: 'The open-Sundays line',
		hint: 'Shown when Sundays are open. {openSundays} becomes the number.',
		max: 160
	}
];

/** The open-Sundays line when nobody has written one. */
export const DEFAULT_OPEN_LINE = "You'd help fill {openSundays} open Sundays.";

/** The code words for Social: what shows until someone publishes their own. */
const SOCIAL_WORDS: Omit<InviteWords, 'name'> = {
	text: 'You help plan and make the posts that show the church what is happening: a short clip, a photo with a caption, a Sunday recap.',
	time: 'A little time in the week, on your phone, whenever it suits you.',
	need: 'No experience needed. Someone looks over your first posts with you.',
	why: 'Posts are how people who cannot be in the room still see what we do.',
	learn: 'Short clips, captions that sound like us, and what is safe to share.',
	open: ''
};

const HTML_TAG = /<\/?[a-z!][^>]*>/i;
const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();

/** One field's value if it can be shown: a plain string, not empty, within its limit. */
function usable(field: InviteField, raw: unknown): string | null {
	if (typeof raw !== 'string') return null;
	const v = tidy(raw);
	const max = INVITE_FIELD_INFO.find((f) => f.key === field)!.max;
	return !v || v.length > max || HTML_TAG.test(v) ? null : v;
}

/** What the invite row for a key says: the flag, and any valid fields it carries. */
export interface InviteMeta {
	looking: boolean;
	fields: Partial<Record<InviteField, string>>;
}

export function inviteMetaOf(meta: unknown): InviteMeta {
	const m = meta && typeof meta === 'object' ? (meta as Record<string, unknown>) : {};
	const fields: Partial<Record<InviteField, string>> = {};
	for (const f of INVITE_FIELDS) {
		const v = usable(f, m[f]);
		if (v) fields[f] = v;
	}
	return { looking: m.looking === true, fields };
}

/**
 * The words for one invitation: a job's own wording (what it is, the time, the need, why, learn)
 * or Social's; a published `invite` row may override any field, and always may say "Looking for
 * people". Live values are tokens in the text, filled by `fillTokens`.
 */
export function inviteWords(
	key: InviteKey,
	jobs: Partial<Record<JobKey, JobWording>>,
	meta: InviteMeta | null
): InviteWords {
	const job = key === 'social' ? null : (jobs[key] ?? null);
	const base = job
		? { text: job.text, time: job.time, need: job.need, why: job.why, learn: job.learn, open: '' }
		: SOCIAL_WORDS;
	const words = { ...base, ...(meta?.fields ?? {}) };
	return { name: key === 'social' ? 'Social' : jobName(key), ...words };
}

/** Put the live values into a line. Unknown tokens are left out, never shown as braces. */
export function fillTokens(line: string, values: { openSundays: number }): string {
	const filled = tidy(
		line.replace(/\{(\w+)\}/g, (_, k: string) =>
			k === 'openSundays' ? String(values.openSundays) : ''
		)
	);
	// "1 open Sundays" reads wrong: one Sunday is a Sunday.
	return filled.replace(/\b1 open Sundays\b/g, '1 open Sunday');
}

export interface InviteProblem {
	field: string;
	message: string;
}

/** A saved invite row: a flag and valid fields. Anything over a limit or with markup is refused. */
export function validateInvite(
	input: Partial<Record<InviteField, string>> & { looking?: boolean }
): { ok: true; meta: Record<string, unknown> } | { ok: false; problems: InviteProblem[] } {
	const problems: InviteProblem[] = [];
	const meta: Record<string, unknown> = { looking: input.looking === true };
	for (const info of INVITE_FIELD_INFO) {
		const raw = tidy(String(input[info.key] ?? ''));
		if (!raw) continue;
		if (raw.length > info.max)
			problems.push({
				field: info.key,
				message: `Keep this under ${info.max} characters (it is ${raw.length}).`
			});
		else if (HTML_TAG.test(raw))
			problems.push({ field: info.key, message: 'Plain words only, no markup.' });
		else meta[info.key] = raw;
	}
	return problems.length ? { ok: false, problems } : { ok: true, meta };
}
