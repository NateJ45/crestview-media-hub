// "Publish later" for the public pages (table page_schedule, migrations/0018). A plan holds
// the page's saved working copy exactly as it was when the time was picked; later edits stay
// in the working copy. One pending plan per page: a new one cancels the old.
//
// runDuePageSchedules is what the 5-minute pull (/api/pull) calls in waitUntil, like
// maybeRecordDailyStats: for each plan that is due it checks the content again
// (validatePageMeta) and that the person who planned it may still publish that page (home
// needs pages.publish.home), then makes it live with publishContent and records done, or
// records the problem. It never throws. Public requests never come here.
import { can, type Capability } from '#lib/capabilities.js';
import { validatePageMeta } from '#lib/blocks/validate.js';
import { getDocument, publishContent, type Doc } from './documents';
import { accessByEmail } from './sign-in-access';

export type PageSchedule = {
	id: number;
	documentId: string;
	title: string;
	meta: Record<string, unknown>;
	publishAt: string;
	createdBy: string;
	createdAt: string;
	doneAt: string | null;
	cancelledAt: string | null;
	problem: string | null;
};

type Row = {
	id: number;
	document_id: string;
	title: string;
	meta: string;
	publish_at: string;
	created_by: string;
	created_email: string;
	created_at: string;
	done_at: string | null;
	cancelled_at: string | null;
	problem: string | null;
};

const toSchedule = (r: Row): PageSchedule => {
	let meta: Record<string, unknown> = {};
	try {
		meta = JSON.parse(r.meta);
	} catch {
		/* shown as a problem when it runs */
	}
	return {
		id: r.id,
		documentId: r.document_id,
		title: r.title,
		meta,
		publishAt: r.publish_at,
		createdBy: r.created_by,
		createdAt: r.created_at,
		doneAt: r.done_at,
		cancelledAt: r.cancelled_at,
		problem: r.problem
	};
};

const PENDING = `done_at IS NULL AND cancelled_at IS NULL`;

/** What publishing this page needs: home is the front door, so admins only. */
export const publishCapsFor = (slug: string): Capability[] =>
	slug === 'home' ? ['pages.publish', 'pages.publish.home'] : ['pages.publish'];

/** The page's pending plan, if any. */
export async function pendingSchedule(
	db: D1Database,
	documentId: string
): Promise<PageSchedule | null> {
	const r = await db
		.prepare(`SELECT * FROM page_schedule WHERE document_id = ? AND ${PENDING}`)
		.bind(documentId)
		.first<Row>();
	return r ? toSchedule(r) : null;
}

/** The page's most recent plan that ran but could not publish (to say so on the editor). */
export async function lastScheduleProblem(
	db: D1Database,
	documentId: string
): Promise<PageSchedule | null> {
	const r = await db
		.prepare(
			`SELECT * FROM page_schedule WHERE document_id = ? AND cancelled_at IS NULL AND done_at IS NOT NULL
			 ORDER BY id DESC LIMIT 1`
		)
		.bind(documentId)
		.first<Row>();
	return r && r.problem ? toSchedule(r) : null;
}

/** Every pending plan, by page id (for /admin/pages). */
export async function pendingSchedules(db: D1Database): Promise<Map<string, PageSchedule>> {
	const { results } = await db
		.prepare(`SELECT * FROM page_schedule WHERE ${PENDING} ORDER BY publish_at`)
		.all<Row>();
	return new Map(results.map((r) => [r.document_id, toSchedule(r)]));
}

export type ScheduleProblem = 'past' | 'invalid' | 'not-found';

/**
 * Plans the page's saved working copy to go live at `at`, replacing any pending plan. The
 * caller has already checked the person may publish this page.
 */
export async function schedulePublish(
	db: D1Database,
	doc: Doc,
	at: Date,
	who: { rota: string; email: string },
	now = new Date()
): Promise<{ ok: true; schedule: PageSchedule } | { ok: false; problem: ScheduleProblem }> {
	if (doc.status === 'archived') return { ok: false, problem: 'not-found' };
	if (at.getTime() <= now.getTime()) return { ok: false, problem: 'past' };
	if (!validatePageMeta(doc.meta).ok) return { ok: false, problem: 'invalid' };
	const stamp = now.toISOString();
	await db.batch([
		db
			.prepare(`UPDATE page_schedule SET cancelled_at = ? WHERE document_id = ? AND ${PENDING}`)
			.bind(stamp, doc.id),
		db
			.prepare(
				`INSERT INTO page_schedule (document_id, title, meta, publish_at, created_by, created_email, created_at)
				 VALUES (?, ?, ?, ?, ?, ?, ?)`
			)
			.bind(
				doc.id,
				doc.title,
				JSON.stringify(doc.meta),
				at.toISOString(),
				who.rota,
				who.email.toLowerCase(),
				stamp
			)
	]);
	return { ok: true, schedule: (await pendingSchedule(db, doc.id))! };
}

/** Cancels the page's pending plan. True when there was one. */
export async function cancelSchedule(
	db: D1Database,
	documentId: string,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(`UPDATE page_schedule SET cancelled_at = ? WHERE document_id = ? AND ${PENDING}`)
		.bind(now.toISOString(), documentId)
		.run();
	return (r.meta?.changes ?? 0) > 0;
}

export type RunResult = { published: number; problems: number; failed: boolean };

/** Publishes every plan that is due. Never throws: a failure cannot break the pull. */
export async function runDuePageSchedules(
	db: D1Database,
	now = new Date(),
	adminEmails?: string
): Promise<RunResult> {
	const out: RunResult = { published: 0, problems: 0, failed: false };
	try {
		const stamp = now.toISOString();
		const { results } = await db
			.prepare(
				`SELECT * FROM page_schedule WHERE ${PENDING} AND publish_at <= ? ORDER BY publish_at`
			)
			.bind(stamp)
			.all<Row>();
		for (const r of results) {
			// Claim the plan first, so two pulls at once cannot both publish it.
			const claim = await db
				.prepare(`UPDATE page_schedule SET done_at = ? WHERE id = ? AND ${PENDING}`)
				.bind(stamp, r.id)
				.run();
			if ((claim.meta?.changes ?? 0) === 0) continue;
			const problem = await runOne(db, r, now, adminEmails).catch(
				(e: unknown) => `It could not be published: ${(e as Error)?.message ?? 'unknown error'}`
			);
			if (problem) {
				out.problems++;
				await db
					.prepare(`UPDATE page_schedule SET problem = ? WHERE id = ?`)
					.bind(problem.slice(0, 300), r.id)
					.run();
				console.error(`scheduled publish ${r.id} not done: ${problem}`);
			} else out.published++;
		}
	} catch (e) {
		console.error('scheduled publishes failed', e);
		out.failed = true;
	}
	return out;
}

/** One due plan: null when it went live, otherwise the problem in plain words. */
async function runOne(
	db: D1Database,
	r: Row,
	now: Date,
	adminEmails: string | undefined
): Promise<string | null> {
	const doc = await getDocument(db, r.document_id);
	if (!doc || doc.status === 'archived') return 'The page is not there any more.';
	let meta: unknown;
	try {
		meta = JSON.parse(r.meta);
	} catch {
		return 'The planned words could not be read.';
	}
	if (!validatePageMeta(meta).ok) return 'The planned words did not pass the page checks.';
	const access = await accessByEmail(db, r.created_email, adminEmails);
	if (!access || !publishCapsFor(doc.slug).every((c) => can(access.roles, c)))
		return `${r.created_by} can no longer publish this page, so it was not published.`;
	const p = await publishContent(
		db,
		doc.id,
		{ title: r.title, body: '', meta: meta as Record<string, unknown> },
		r.created_by,
		'Published at the planned time',
		now
	);
	return p.ok ? null : `It could not be published (${p.problem}).`;
}
