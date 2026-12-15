// Job wording in D1: documents of kind `job`, one per job key (src/lib/job-wording.ts has the
// shape). Readers get `getJobWording` (the published words over the code defaults) or
// `getPublishedJobFields` (only what a published document says, for laying over page blocks);
// both never throw, so a bad row or D1 being down leaves the code words showing.
//
// These helpers do not check who is asking: routes call requireCan(locals, 'pages.edit').
import type { JobKey } from '#lib/content/hub.js';
import type { PageMeta } from '#lib/blocks/types.js';
import { jobInUse } from '#lib/catalog.js';
import {
	JOB_KEYS_ALL,
	JOB_KIND,
	applyJobWording,
	defaultJobWording,
	jobName,
	mergeJobWording,
	publishedJobFields,
	withoutRetiredJobs,
	type JobWording
} from '#lib/job-wording.js';
import {
	BUILT_IN_NOTE,
	archive,
	createDocument,
	getBySlug,
	listDocuments,
	publish,
	restore,
	saveDraft,
	unarchive,
	type Doc,
	type DocResult
} from './documents.js';

/** Only the valid, non-empty fields of each published job document. Never throws. */
export async function getPublishedJobFields(
	db: D1Database
): Promise<Partial<Record<JobKey, Partial<JobWording>>>> {
	const out: Partial<Record<JobKey, Partial<JobWording>>> = {};
	try {
		for (const d of await listDocuments(db, JOB_KIND)) {
			const key = JOB_KEYS_ALL.find((k) => k === d.slug);
			if (!key || d.status !== 'published' || !d.published) continue;
			const fields = publishedJobFields(d.published.meta);
			if (Object.keys(fields).length) out[key] = fields;
		}
	} catch {
		/* the code words stand */
	}
	return out;
}

/** What the screens use: every job's words, published over the code defaults. Never throws. */
export async function getJobWording(db: D1Database): Promise<Record<JobKey, JobWording>> {
	const published = await getPublishedJobFields(db);
	return Object.fromEntries(
		JOB_KEYS_ALL.map((k) => [k, mergeJobWording(k, published[k])])
	) as Record<JobKey, JobWording>;
}

/**
 * The page with the published job words laid over its job cards, and without the jobs a team
 * has stopped using (`withoutRetiredJobs`). Never throws.
 */
export async function withJobWording(db: D1Database, meta: PageMeta): Promise<PageMeta> {
	try {
		return withoutRetiredJobs(applyJobWording(meta, await getPublishedJobFields(db)), jobInUse);
	} catch {
		return meta;
	}
}

export type JobState = 'code' | 'draft' | 'live' | 'changes';

export interface JobRow {
	key: JobKey;
	name: string;
	state: JobState;
	editedBy: string | null;
	editedAt: string | null;
}

/** The six jobs and where each stands, for the list. */
export async function listJobs(db: D1Database): Promise<JobRow[]> {
	const docs = await listDocuments(db, JOB_KIND);
	return JOB_KEYS_ALL.map((key) => {
		const d = docs.find((x) => x.slug === key);
		return {
			key,
			name: jobName(key),
			state: !d ? 'code' : d.status === 'draft' ? 'draft' : d.hasChanges ? 'changes' : 'live',
			editedBy: d?.updatedBy ?? null,
			editedAt: d?.updatedAt ?? null
		};
	});
}

/** The editor's view: the document with its working copy, or null if nobody has saved yet. */
export async function getJobDoc(db: D1Database, key: JobKey): Promise<Doc | null> {
	return getBySlug(db, JOB_KIND, key);
}

/** The words as the form should open: the working copy over the code defaults. */
export function wordingOfDoc(key: JobKey, doc: Doc | null): JobWording {
	return mergeJobWording(key, doc?.meta);
}

/** Saves the working copy, creating the document on the first save. Readers see it after publish. */
export async function saveJobWording(
	db: D1Database,
	key: JobKey,
	wording: JobWording,
	note: string,
	by: string,
	expectedUpdatedAt?: string,
	now = new Date()
): Promise<DocResult> {
	const title = `${jobName(key)} wording`;
	let doc = await getBySlug(db, JOB_KIND, key);
	if (!doc) {
		const made = await createDocument(
			db,
			{ kind: JOB_KIND, slug: key, title, meta: { ...defaultJobWording(key) } },
			by,
			now,
			BUILT_IN_NOTE
		);
		if (!made.ok) return made;
		doc = made.doc;
		expectedUpdatedAt = undefined;
	}
	return saveDraft(db, doc.id, { title, meta: { ...wording }, note, expectedUpdatedAt }, by, now);
}

export async function publishJobWording(
	db: D1Database,
	key: JobKey,
	by: string,
	note = ''
): Promise<DocResult> {
	const doc = await getBySlug(db, JOB_KIND, key);
	if (!doc) return { ok: false, problem: 'not-found' };
	return publish(db, doc.id, by, note);
}

export async function restoreJobWording(
	db: D1Database,
	key: JobKey,
	revisionId: number,
	by: string
): Promise<DocResult> {
	const doc = await getBySlug(db, JOB_KIND, key);
	if (!doc) return { ok: false, problem: 'not-found' };
	return restore(db, doc.id, revisionId, by);
}

/** Back to the code words: hides the document (kept with every revision). */
export async function archiveJobWording(
	db: D1Database,
	key: JobKey,
	by: string
): Promise<DocResult> {
	const doc = await getBySlug(db, JOB_KIND, key);
	if (!doc) return { ok: false, problem: 'not-found' };
	return archive(db, doc.id, by);
}

export async function unarchiveJobWording(
	db: D1Database,
	key: JobKey,
	by: string
): Promise<DocResult> {
	const doc = await getBySlug(db, JOB_KIND, key);
	if (!doc) return { ok: false, problem: 'not-found' };
	return unarchive(db, doc.id, by);
}
