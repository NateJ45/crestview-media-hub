// Website and words (/admin/content): the loads and the one action behind the list that took in the
// old Public pages, Job wording and Social lists pages and the brand kit's lists (step 11, part 4).
// Each part is loaded under the capability of the page it came from and is left out of the data
// otherwise (never drawn then hidden), read together in one Promise.all:
//   public pages and job wording `pages.edit`    social lists `social.manage`
//   youth lists `social.youth.approve` and the youth switch on    brand kit `brand.edit`
// The list itself opens for `content.list`. Someone who only approves youth posts never opens it: they
// have the youth lists' own editors (`/admin/content/social` sends them to the first). "Copy today's
// words in" is no longer a page's button: the page editor offers it for its own page, and the old
// `seed` action stays here for a tab left open on the old Public pages page.
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import type { BlockType } from '#lib/blocks/types.js';
import { BRAND_KIND, BRAND_LISTS } from '#lib/brand.js';
import type { PageSlug } from '#lib/content/pages/index.js';
import { ALL_SOCIAL_LISTS, SOCIAL_LIST_KIND } from '#lib/social-lists.js';
import { churchMoment } from '#lib/service-status.js';
import {
	jobWordRow,
	listWordRow,
	pageWordRow,
	wordsParts,
	type WordRow,
	type WordsParts
} from '#lib/website-words.js';
import { audit } from './db.js';
import { listDocuments, type Doc } from './documents.js';
import { requireCan } from './guards.js';
import { youthAccountOn } from './hub-settings.js';
import { listJobs } from './job-wording.js';
import { isStale, listPages, loadPage, seedPages } from './public-pages.js';

type LoadEvent = { locals: App.Locals; url: URL };

/** Who may open the list (`content.list`), and which parts they have. */
export async function wordsAccess(locals: App.Locals, url: URL): Promise<WordsParts> {
	requireCan(locals, 'content.list', url);
	// The switch is read only for someone it could matter to.
	const youthOn = can(locals.roles, 'social.youth.approve') ? await youthAccountOn(env.DB) : false;
	return wordsParts(locals.roles, youthOn);
}

const docsByKind = async (db: D1Database, kind: string) => {
	const m = new Map<string, Doc>();
	for (const d of await listDocuments(db, kind, { includeArchived: true })) m.set(d.slug, d);
	return m;
};
const docLike = (d: Doc | undefined) =>
	d
		? {
				published: Boolean(d.published),
				hasChanges: d.hasChanges,
				updatedBy: d.updatedBy || null,
				updatedAt: d.updatedAt || null
			}
		: null;

/** The list page's own data. Never reads the `?show=` view: the page picks it (docs/PERFORMANCE.md). */
export async function wordsLoad({ locals, url }: LoadEvent) {
	const parts = await wordsAccess(locals, url);
	const db = env.DB;
	const [pages, jobs, socialDocs, brandDocs] = await Promise.all([
		parts.pages ? readPages(db) : null,
		parts.jobs ? listJobs(db) : null,
		parts.social || parts.youth ? docsByKind(db, SOCIAL_LIST_KIND) : null,
		parts.brand ? docsByKind(db, BRAND_KIND) : null
	]);
	const rows: WordRow[] = [
		...(pages?.rows ?? []),
		...(jobs ?? []).map(jobWordRow),
		...(socialDocs
			? ALL_SOCIAL_LISTS.filter((l) => (l.youth ? parts.youth : parts.social)).map((l) =>
					listWordRow(
						'social',
						l,
						docLike(socialDocs.get(l.slug)),
						`/admin/content/social/${l.key}`
					)
				)
			: []),
		...(brandDocs
			? BRAND_LISTS.map((l) =>
					listWordRow('brand', l, docLike(brandDocs.get(l.slug)), `/admin/content/brand/${l.key}`)
				)
			: [])
	];
	return {
		wordRows: rows,
		/** Each public page's outline, for the cards (only with `pages.edit`). */
		pageOutlines: pages?.outlines ?? null
	};
}

async function readPages(db: D1Database) {
	const pages = await listPages(db);
	// Each card draws the page's outline: the kinds of section visitors see, top to bottom.
	const outlines = await Promise.all(
		pages.map(async (p) =>
			(await loadPage(db, p.slug)).meta.blocks.filter((b) => !b.hidden).map((b) => b.type)
		)
	);
	return {
		rows: pages.map((p) =>
			pageWordRow({ ...p, scheduledWhen: p.scheduledAt ? churchMoment(p.scheduledAt) : null })
		),
		outlines: Object.fromEntries(pages.map((p, i) => [p.slug, outlines[i]])) as Record<
			string,
			BlockType[]
		>
	};
}

/**
 * The page editor's offer of "Copy today's words in" for ITS page: the same people as before
 * (`pages.publish`, and for Home `pages.publish.home` too), only while the page is missing or still
 * an untouched older copy. Null when there is nothing to offer.
 */
export async function seedOffer(
	locals: App.Locals,
	slug: PageSlug,
	doc: Doc | null
): Promise<{ missing: boolean } | null> {
	if (!can(locals.roles, 'pages.publish')) return null;
	if (slug === 'home' && !can(locals.roles, 'pages.publish.home')) return null;
	if (!doc) return { missing: true };
	return (await isStale(env.DB, doc, slug)) ? { missing: false } : null;
}

const count = (n: number) => `${n} page${n === 1 ? '' : 's'}`;

function seedReply(r: { made: string[]; refreshed: string[]; skipped: string[] }) {
	if (!r.made.length && !r.refreshed.length) {
		return fail(400, {
			message: r.skipped.length
				? 'Only an admin can copy in the home page.'
				: 'Nothing to copy in: every page is already here.'
		});
	}
	const done = [
		r.made.length ? `Copied in ${count(r.made.length)}, word for word.` : '',
		r.refreshed.length ? `Brought ${count(r.refreshed.length)} up to today's words.` : '',
		'Visitors see no change.',
		r.skipped.length ? 'The home page needs an admin.' : ''
	];
	return { message: done.filter(Boolean).join(' ') };
}

/** The old Public pages page's `seed`: every page that needs it. Kept for a tab left open. */
export async function seedAllAction({ locals, url }: LoadEvent) {
	const { rota } = requireCan(locals, 'pages.publish', url);
	const r = await seedPages(env.DB, (slug) =>
		slug === 'home' ? can(locals.roles, 'pages.publish.home') : true
	);
	await audit(env.DB, rota, 'pages.seed', r);
	return seedReply(r);
}

/** The page editor's `seed`: this one page only; the same audit name and the same words. */
export async function seedOneAction({ locals, url }: LoadEvent, slug: PageSlug) {
	const { rota } = requireCan(locals, 'pages.publish', url);
	const r = await seedPages(
		env.DB,
		(s) => s === slug && (slug !== 'home' || can(locals.roles, 'pages.publish.home'))
	);
	// The other pages are never allowed here, so they are not "skipped by a missing right".
	const mine = { ...r, skipped: r.skipped.filter((s) => s === slug) };
	await audit(env.DB, rota, 'pages.seed', mine);
	return seedReply(mine);
}
