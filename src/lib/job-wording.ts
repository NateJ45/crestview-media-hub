// Job wording: what each job says on the public site, edited in the hub. One `documents` row
// per job (kind `job`, slug = job key), meta only, holding the seven text fields below. The
// key, name, colour, icon, team and photo stay in code, and the code text (jobDetails,
// jobTime, jobWhy, jobLearn in content/jobs.ts) stays as the default, so an unsaved, missing
// or invalid document never empties a card.
//
// Which wins: a published job document beats the text of the same job inside a public page's
// `jobCards` block, wherever the field has a value (applyJobWording, used by loadPage). Pure:
// the server reads and saves (server/job-wording.ts), this decides what is valid.
import type { JobKey } from '#lib/content/hub.js';
import { jobDetails, jobLearn, jobTime, jobWhy } from '#lib/content/jobs.js';
import { JOB_KEYS, type PageMeta } from '#lib/blocks/types.js';

export const JOB_KIND = 'job';
export const JOB_KEYS_ALL: readonly JobKey[] = JOB_KEYS;

export const JOB_FIELDS = ['text', 'time', 'when', 'need', 'cta', 'why', 'learn'] as const;
export type JobField = (typeof JOB_FIELDS)[number];
export type JobWording = Record<JobField, string>;

export type JobFieldGroup = 'card' | 'page';

export const JOB_GROUPS: { key: JobFieldGroup; label: string }[] = [
	{ key: 'card', label: 'On the card' },
	{ key: 'page', label: 'On the job page' }
];

export interface JobFieldInfo {
	key: JobField;
	label: string;
	hint: string;
	max: number;
	long: boolean;
	/** Where the public site shows it: on the job card, or on the job page (and story card). */
	group: JobFieldGroup;
}

/**
 * The form: plain labels, a one-line hint each, the longest each may be. `group` follows the
 * public components: the grid card draws text (first sentence), time and cta; the jobs page
 * draws text, time, when, need and cta; the story card draws why and learn. So text, time and
 * cta are "card"; when, need, why and learn are "page".
 */
export const JOB_FIELD_INFO: JobFieldInfo[] = [
	{
		key: 'text',
		label: 'What it is',
		hint: 'One or two sentences on what the job is. Cards show the first sentence.',
		max: 400,
		long: true,
		group: 'card'
	},
	{
		key: 'time',
		label: 'The time it asks',
		hint: 'One short line, like "One service, arriving early".',
		max: 200,
		long: false,
		group: 'card'
	},
	{
		key: 'when',
		label: 'On a Sunday',
		hint: 'What a Sunday looks like for this job.',
		max: 300,
		long: true,
		group: 'page'
	},
	{
		key: 'need',
		label: 'What you need to know',
		hint: 'What someone needs to bring or know before they start.',
		max: 300,
		long: true,
		group: 'page'
	},
	{
		key: 'cta',
		label: 'Button words',
		hint: 'The words on the button, like "Try Sound with someone beside you".',
		max: 80,
		long: false,
		group: 'card'
	},
	{
		key: 'why',
		label: 'Why people do it',
		hint: 'One or two sentences. Shown on the story style of the jobs.',
		max: 250,
		long: true,
		group: 'page'
	},
	{
		key: 'learn',
		label: 'What you learn',
		hint: 'One or two sentences. Shown on the story style of the jobs.',
		max: 250,
		long: true,
		group: 'page'
	}
];

export function isJobKey(s: string): s is JobKey {
	return (JOB_KEYS_ALL as readonly string[]).includes(s);
}

/** The plain name of a job, from code. */
export function jobName(key: JobKey): string {
	return jobDetails.find((j) => j.key === key)?.name ?? key;
}

/** The code text for a job: what shows until someone publishes their own. */
export function defaultJobWording(key: JobKey): JobWording {
	const d = jobDetails.find((j) => j.key === key);
	return {
		text: d?.text ?? '',
		time: jobTime[key] ?? '',
		when: d?.when ?? '',
		need: d?.need ?? '',
		cta: d?.cta ?? '',
		why: jobWhy[key] ?? '',
		learn: jobLearn[key] ?? ''
	};
}

const HTML_TAG = /<\/?[a-z!][^>]*>/i;
const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();

/** One field's value if it can be shown: a string, plain, not empty, not too long. */
function usable(info: JobFieldInfo, raw: unknown): string | null {
	if (typeof raw !== 'string') return null;
	const v = tidy(raw);
	if (!v || v.length > info.max || HTML_TAG.test(v)) return null;
	return v;
}

/** Only the fields of a stored meta that are valid and not empty (unknown ones ignored). */
export function publishedJobFields(meta: unknown): Partial<JobWording> {
	const out: Partial<JobWording> = {};
	if (!meta || typeof meta !== 'object') return out;
	for (const info of JOB_FIELD_INFO) {
		const v = usable(info, (meta as Record<string, unknown>)[info.key]);
		if (v !== null) out[info.key] = v;
	}
	return out;
}

/** A job's words: the stored meta over the code defaults, field by field. */
export function mergeJobWording(key: JobKey, meta: unknown): JobWording {
	return { ...defaultJobWording(key), ...publishedJobFields(meta) };
}

export interface JobProblem {
	field: string;
	message: string;
}

export type JobValidation =
	{ ok: true; wording: JobWording } | { ok: false; problems: JobProblem[] };

/** Checks what the form sent: every field filled in, short enough, plain text. */
export function validateJobWording(meta: unknown): JobValidation {
	const src = meta && typeof meta === 'object' ? (meta as Record<string, unknown>) : {};
	const problems: JobProblem[] = [];
	const wording = {} as JobWording;
	for (const info of JOB_FIELD_INFO) {
		const raw = src[info.key];
		const v = typeof raw === 'string' ? tidy(raw) : '';
		wording[info.key] = v;
		if (!v) problems.push({ field: info.key, message: `Write something for "${info.label}".` });
		else if (v.length > info.max)
			problems.push({
				field: info.key,
				message: `"${info.label}" is ${v.length} characters. Keep it to ${info.max} or fewer.`
			});
		else if (HTML_TAG.test(v))
			problems.push({
				field: info.key,
				message: `"${info.label}" is plain words only. Take out anything in angle brackets.`
			});
	}
	return problems.length ? { ok: false, problems } : { ok: true, wording };
}

/**
 * The page with the published job words laid over every `jobCards` job: only the fields a
 * published document has a value for; name, key, picture and clip always stay the block's.
 * Returns the same object when nothing applies.
 */
export function applyJobWording(
	meta: PageMeta,
	published: Partial<Record<JobKey, Partial<JobWording>>>
): PageMeta {
	if (!Object.keys(published).length) return meta;
	let changed = false;
	const blocks = meta.blocks.map((b) => {
		if (b.type !== 'jobCards') return b;
		changed = true;
		return {
			...b,
			jobs: b.jobs.map((j) => {
				const w = published[j.key];
				return w ? { ...j, ...w } : j;
			})
		};
	});
	return changed ? { ...meta, blocks } : meta;
}
