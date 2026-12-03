// Hub settings in D1: the `settings`/`hub` document (kind `settings`, meta only). Readers get
// `getHubSettings`, the published meta merged over the code defaults, and it never throws: any
// error gives the defaults, so a screen is never empty. A setting has no draft: saving
// publishes at once, with the person's note, and so does bringing an old version back.
//
// These helpers do not check who is asking: routes call requireCan(locals, 'settings.edit').
import { error } from '@sveltejs/kit';
import {
	HUB_SETTINGS_DEFAULTS,
	SETTINGS_KIND,
	SETTINGS_SLUG,
	SETTINGS_TITLE,
	mergeHubSettings,
	youthOn,
	teamFocusOn,
	type HubSettings
} from '#lib/hub-settings.js';
import {
	BUILT_IN_NOTE,
	createDocument,
	getBySlug,
	getPublished,
	publish,
	restore,
	saveDraft,
	type Doc,
	type DocProblem,
	type DocResult
} from './documents.js';

/** What the screens use: the live settings over the defaults. Never throws. */
export async function getHubSettings(db: D1Database): Promise<HubSettings> {
	try {
		const live = await getPublished(db, SETTINGS_KIND, SETTINGS_SLUG);
		return live ? mergeHubSettings(live.meta) : HUB_SETTINGS_DEFAULTS;
	} catch {
		return HUB_SETTINGS_DEFAULTS;
	}
}

/** Is the youth account on? Never throws: any error reads as off. */
export async function youthAccountOn(db: D1Database): Promise<boolean> {
	try {
		return youthOn(await getHubSettings(db));
	} catch {
		return false;
	}
}

/** Is "Ask in turn" on (cover-cascade.ts)? Never throws: any error reads as off. */
export async function cascadeOn(db: D1Database): Promise<boolean> {
	try {
		return (await getHubSettings(db)).coverCascade === true;
	} catch {
		return false;
	}
}

/** Is team focus on? Never throws: any error reads as off (everyone sees the hub as today). */
export async function teamFocusOnFor(db: D1Database): Promise<boolean> {
	try {
		return teamFocusOn(await getHubSettings(db));
	} catch {
		return false;
	}
}

/** Youth screens and actions: a plain 404 while the switch is off. */
export async function requireYouthOn(db: D1Database): Promise<void> {
	if (!(await youthAccountOn(db))) error(404, 'Not found');
}

/** The editor's view: the document (with its working copy) or null if nobody has saved yet. */
export async function getHubSettingsDoc(db: D1Database): Promise<Doc | null> {
	return getBySlug(db, SETTINGS_KIND, SETTINGS_SLUG);
}

/** The settings as the form should open: the working copy if there is one, else the live ones. */
export function settingsOfDoc(doc: Doc | null): HubSettings {
	return doc ? mergeHubSettings(doc.meta) : HUB_SETTINGS_DEFAULTS;
}

/**
 * Saves and publishes at once. Creates the document on the first save. `expectedUpdatedAt` is
 * the updatedAt the screen opened ('conflict' if someone saved since).
 */
export async function saveHubSettings(
	db: D1Database,
	settings: HubSettings,
	note: string,
	by: string,
	expectedUpdatedAt?: string
): Promise<DocResult> {
	const meta = { ...settings };
	let doc = await getBySlug(db, SETTINGS_KIND, SETTINGS_SLUG);
	if (!doc) {
		const made = await createDocument(
			db,
			{
				kind: SETTINGS_KIND,
				slug: SETTINGS_SLUG,
				title: SETTINGS_TITLE,
				meta: { ...HUB_SETTINGS_DEFAULTS }
			},
			by,
			new Date(),
			BUILT_IN_NOTE
		);
		if (!made.ok) return made;
		doc = made.doc;
		expectedUpdatedAt = undefined;
	}
	const saved = await saveDraft(
		db,
		doc.id,
		{ title: SETTINGS_TITLE, meta, note, expectedUpdatedAt },
		by
	);
	if (!saved.ok) return saved;
	return publish(db, saved.doc.id, by, note);
}

/** Brings an old version back and makes it live at once. */
export async function restoreHubSettings(
	db: D1Database,
	revisionId: number,
	by: string
): Promise<DocResult> {
	const doc = await getBySlug(db, SETTINGS_KIND, SETTINGS_SLUG);
	if (!doc) return { ok: false, problem: 'not-found' satisfies DocProblem };
	const r = await restore(db, doc.id, revisionId, by);
	if (!r.ok) return r;
	return publish(db, r.doc.id, by, 'Brought back an older version');
}
