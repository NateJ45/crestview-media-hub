// Job wording: what each job says on the public site, edited in the hub. One `documents` row
// per job (kind `job`, slug = job key), meta only, holding the text fields below (seven for
// the public site, and `tips` for the hub's This Sunday page, one tip a line). The
// key, name, colour, icon, team and photo stay in code, and the code text (jobDetails,
// jobTime, jobWhy, jobLearn in content/jobs.ts) stays as the default, so an unsaved, missing
// or invalid document never empties a card.
//
// Which wins: a published job document beats the text of the same job inside a public page's
// `jobCards` block, wherever the field has a value (applyJobWording, used by loadPage). Pure:
// the server reads and saves (server/job-wording.ts), this decides what is valid.
import type { JobKey } from '#lib/content/hub.js';
import { jobDetails, jobLearn, jobTime, jobTips, jobWhy } from '#lib/content/jobs.js';
import { JOB_KEYS, type Block, type PageMeta } from '#lib/blocks/types.js';

export const JOB_KIND = 'job';
export const JOB_KEYS_ALL: readonly JobKey[] = JOB_KEYS;

export const JOB_FIELDS = ['text', 'time', 'when', 'need', 'cta', 'why', 'learn', 'tips'] as const;
export type JobField = (typeof JOB_FIELDS)[number];
export type JobWording = Record<JobField, string>;

export type JobFieldGroup = 'card' | 'page' | 'hub';

export const JOB_GROUPS: { key: JobFieldGroup; label: string }[] = [
	{ key: 'card', label: 'On the card' },
	{ key: 'page', label: 'On the job page' },
	{ key: 'hub', label: 'In the hub, on the service page' }
];

export interface JobFieldInfo {
	key: JobField;
	label: string;
	hint: string;
	max: number;
	long: boolean;
	/** Where it shows: on the public job card, on the job page (and story card), or in the hub. */
	group: JobFieldGroup;
	/** A short list, one item a line: line breaks are kept (every other field is one run of words). */
	lines?: boolean;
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
		hint: 'The words on the button, like "Try Sound".',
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
	},
	{
		key: 'tips',
		label: 'Tips for doing it well',
		hint: 'Up to five short tips, one a line. The person on this job sees them on the service page.',
		max: 600,
		long: true,
		group: 'hub',
		lines: true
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
		learn: jobLearn[key] ?? '',
		tips: (jobTips[key] ?? []).join('\n')
	};
}

const HTML_TAG = /<\/?[a-z!][^>]*>/i;
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
/** One run of words, or for a list field one tidy line per item (blank lines dropped). */
const tidy = (s: string, lines = false) =>
	lines ? s.split(/\r?\n/).map(oneLine).filter(Boolean).join('\n') : oneLine(s);

/** How many tips This Sunday shows. */
export const TIPS_MAX = 5;
/** The tips of a job as a list: one a line, the first five. */
export const tipsOf = (w: Pick<JobWording, 'tips'>): string[] =>
	tidy(w.tips, true).split('\n').filter(Boolean).slice(0, TIPS_MAX);

/** One field's value if it can be shown: a string, plain, not empty, not too long. */
function usable(info: JobFieldInfo, raw: unknown): string | null {
	if (typeof raw !== 'string') return null;
	const v = tidy(raw, info.lines);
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
		const v = typeof raw === 'string' ? tidy(raw, info.lines) : '';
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
 * The page without the jobs a team has stopped using (`inUse` false): their cards, the control
 * room's deck and stations (a station keeps its words, without the job), the cover's marks and the
 * "What you'd do" columns. The stored page is never changed, so "Bring back" shows them again.
 * Returns the same object when nothing applies.
 */
export function withoutRetiredJobs(meta: PageMeta, inUse: (key: string) => boolean): PageMeta {
	let changed = false;
	const keep = <T>(list: T[], key: (x: T) => string): T[] => {
		const out = list.filter((x) => inUse(key(x)));
		if (out.length !== list.length) changed = true;
		return out;
	};
	const blocks = meta.blocks.map((b): Block => {
		switch (b.type) {
			case 'jobCards':
				return { ...b, jobs: keep(b.jobs, (j) => j.key) };
			case 'controlRoom':
				return {
					...b,
					jobs: keep(b.jobs, (j) => j.key),
					stages: b.stages.map((s) => {
						if (!s.job || inUse(s.job)) return s;
						changed = true;
						return { ...s, job: '' };
					})
				};
			case 'jobPair':
				return { ...b, columns: keep(b.columns, (c) => c.job) };
			case 'hero':
				return b.marks ? { ...b, marks: keep(b.marks, (m) => m.job) } : b;
			default:
				return b;
		}
	});
	return changed ? { ...meta, blocks } : meta;
}

/**
 * The page with the published job words laid over every `jobCards` and `controlRoom` job: only the fields a
 * published document has a value for; name, key, picture and clip always stay the block's. A job the
 * page says nothing about (one just added in the page editor) gets the code's words. Returns the same object when nothing applies.
 */
export function applyJobWording(
	meta: PageMeta,
	published: Partial<Record<JobKey, Partial<JobWording>>>
): PageMeta {
	let changed = false;
	const blocks = meta.blocks.map((b) => {
		if (b.type !== 'jobCards' && b.type !== 'controlRoom') return b;
		return {
			...b,
			jobs: b.jobs.map((stored) => {
				const w = published[stored.key];
				if (!w && stored.text) return stored;
				changed = true;
				const { tips: _never, ...code } = defaultJobWording(stored.key);
				const j = stored.text ? stored : { ...stored, ...code };
				if (!w) return j;
				// The tips are the hub's (This Sunday): they never ride on a public block.
				const { tips: _hubOnly, ...pub } = w;
				return { ...j, ...pub };
			})
		};
	});
	return changed ? { ...meta, blocks } : meta;
}
