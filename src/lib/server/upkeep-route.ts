// /admin/feedback is "Hub upkeep" (step 11, part 5): feedback, search, speed, chat oversight and the
// logs as parts of one page, picked by one "Show" menu (`?show=`). Each part is loaded only for the
// people who could open its old page, under that page's own guard, and only the asked part's data is
// read:
//   feedback  `feedback.triage` (the old /admin/feedback)
//   search    `search.manage`   (the old /admin/search)
//   speed     `feedback.triage` (the old /admin/speed)
//   chat      `chat.oversee`, and only while team chat is open to them (the old /admin/chat: a 404 when off)
//   logs      `rota.read`       (the old /admin/logs)
// A person with one part gets no menu and that part's old title. The old pages read no query of
// their own (the log choice and its search, the chat rooms and the search words live on the page),
// so there is no query name to map. Every action asks its own capability again (layout loads do not
// guard form actions); the old addresses keep exporting the same actions.
import { env, waitUntil } from 'cloudflare:workers';
import {
	error,
	fail,
	isHttpError,
	isRedirect,
	redirect,
	type RequestEvent,
	type ServerLoadEvent
} from '@sveltejs/kit';
import { can, type Capability } from '#lib/capabilities.js';
import { chatVoiceOn } from '#lib/hub-settings.js';
import { UPKEEP_VIEWS, type UpkeepView } from '#lib/upkeep-views.js';
import { logsData } from '#lib/server/admin-data.js';
import { backupStatus } from '#lib/server/backup.js';
import { chatOpenFor, notifyChat, oversight, setHidden, viewerOf } from '#lib/server/chat.js';
import { monthUsage, voiceKeysSet } from '#lib/server/chat-voice.js';
import { todayIso } from '#lib/server/db.js';
import { listFeedback, setFeedbackArchived, setFeedbackState } from '#lib/server/feedback.js';
import { requireCan } from '#lib/server/guards.js';
import { getHubSettings } from '#lib/server/hub-settings.js';
import { guideGaps } from '#lib/server/search/ask-feedback.js';
import { settleRead, unconfirmedReads } from '#lib/server/search/ai/ocr.js';
import { handleMiss, missList } from '#lib/server/search/loop.js';
import { archiveWordGroup, listWordGroups, saveWordGroup } from '#lib/server/search/words.js';
import { speedReport } from '#lib/server/speed.js';
import { tourCounts } from '#lib/server/tours.js';

type Event = Pick<ServerLoadEvent, 'url' | 'locals' | 'depends'>;

/** The capability each part's old page asked for. */
const CAP: Record<UpkeepView, Capability> = {
	feedback: 'feedback.triage',
	search: 'search.manage',
	speed: 'feedback.triage',
	chat: 'chat.oversee',
	logs: 'rota.read'
};

/** True when the guard lets the person through; a refusal is false, anything else is rethrown. */
function passes(guard: () => unknown): boolean {
	try {
		guard();
		return true;
	} catch (e) {
		if (isHttpError(e) || isRedirect(e)) return false;
		throw e;
	}
}

/** Which parts this person may open (each under its old page's own guard). */
export async function upkeepViewsFor(locals: App.Locals, url: URL) {
	const ok = (v: UpkeepView) => passes(() => requireCan(locals, CAP[v], url));
	const feedback = ok('feedback');
	const search = ok('search');
	const speed = ok('speed');
	const logs = ok('logs');
	// The old chat page was a 404 while team chat is off (or closed to this person).
	const chat = ok('chat') && (await chatOpenFor(env.DB, viewerOf(locals)));
	return { feedback, search, speed, chat, logs };
}

/** The old page's own refusal for a part the person may not open. */
function refuse(view: UpkeepView, locals: App.Locals, url: URL): never {
	requireCan(locals, CAP[view], url);
	// Only the chat part can pass its capability and still be closed: the switch is off.
	error(404, 'Not found');
}

async function feedbackData(locals: App.Locals) {
	return {
		items: await listFeedback(env.DB),
		// Counts only, never who.
		tourCounts: can(locals.roles, 'tours.counts') ? await tourCounts(env.DB) : null
	};
}

async function searchData() {
	const [misses, gaps, words, reads, guides] = await Promise.all([
		missList(env.DB, todayIso()),
		guideGaps(env.DB, todayIso()),
		listWordGroups(env.DB),
		unconfirmedReads(env.DB),
		env.DB.prepare(
			`SELECT slug, title FROM wiki_pages WHERE archived_at IS NULL AND unpublished = 0 AND area <> 'course' ORDER BY title`
		).all<{ slug: string; title: string }>()
	]);
	return { misses, gaps, words, reads, guides: guides.results };
}

async function chatData(locals: App.Locals) {
	const view = await oversight(env.DB, viewerOf(locals));
	if (!view) error(404, 'Not found');
	// Voice: the month's participant-minutes against the cap, counts only, shown while the switch is on.
	const s = await getHubSettings(env.DB);
	const voice = chatVoiceOn(s)
		? { ...(await monthUsage(env.DB)), cap: s.voiceMinutesCap, keys: voiceKeysSet(env) }
		: null;
	return { ...view, voice };
}

async function logsPart() {
	const [logs, backup] = await Promise.all([logsData(env.DB), backupStatus(env.DB)]);
	// The sync times come from the admin layout (`checkedAt`, `syncedAt`); the backup is the
	// same read Today's strip uses.
	return { ...logs, backup };
}

export async function upkeepLoad(event: Event) {
	const { url, locals, depends } = event;
	depends('rota:data');
	const may = await upkeepViewsFor(locals, url);
	const views = UPKEEP_VIEWS.filter((v) => may[v]);
	if (!views.length) {
		// Nothing at all: the old chat page's 404 for a chat overseer with chat closed, else the
		// feedback page's refusal.
		if (can(locals.roles, CAP.chat)) refuse('chat', locals, url);
		refuse('feedback', locals, url);
	}
	const asked = url.searchParams.get('show') as UpkeepView | null;
	let view: UpkeepView = views[0];
	if (asked && (UPKEEP_VIEWS as readonly string[]).includes(asked)) {
		if (views.includes(asked)) view = asked;
		else refuse(asked, locals, url);
	}
	const base = { view, views };
	switch (view) {
		case 'search':
			return { ...base, view: 'search' as const, search: await searchData() };
		case 'speed':
			return {
				...base,
				view: 'speed' as const,
				speed: { report: await speedReport(env.DB, todayIso()) }
			};
		case 'chat':
			return { ...base, view: 'chat' as const, chat: await chatData(locals) };
		case 'logs':
			return { ...base, view: 'logs' as const, logs: await logsPart() };
		default:
			return { ...base, view: 'feedback' as const, ...(await feedbackData(locals)) };
	}
}

// ---- Actions ----
const field = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

export const feedbackActions = {
	state: async ({ locals, url, request }: RequestEvent) => {
		const { rota } = requireCan(locals, 'feedback.triage', url);
		const f = await request.formData();
		const r = await setFeedbackState(env.DB, String(f.get('id') ?? ''), f.get('state'), rota);
		return r.ok ? { ok: true } : fail(r.status, { message: r.message });
	},
	archive: async ({ locals, url, request }: RequestEvent) => {
		const { rota } = requireCan(locals, 'feedback.triage', url);
		const f = await request.formData();
		const r = await setFeedbackArchived(
			env.DB,
			String(f.get('id') ?? ''),
			f.get('archived') === '1',
			rota
		);
		return r.ok ? { ok: true, message: r.message } : fail(r.status, { message: r.message });
	}
};

export const searchActions = {
	saveWords: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'search.manage', url);
		const f = await request.formData();
		const r = await saveWordGroup(
			env.DB,
			{
				id: field(f, 'id') || undefined,
				words: field(f, 'words'),
				room: field(f, 'room'),
				job: field(f, 'job')
			},
			rota
		);
		if (!r.ok) return fail(400, { message: r.message });
		const miss = field(f, 'miss');
		if (miss) await handleMiss(env.DB, { norm: miss, how: 'word', by: rota });
		return { message: r.message };
	},
	archiveWords: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'search.manage', url);
		const r = await archiveWordGroup(env.DB, field(await request.formData(), 'id'), rota);
		return { message: r.message };
	},
	pin: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'search.manage', url);
		const f = await request.formData();
		const slug = field(f, 'guide');
		const guide = await env.DB.prepare(
			`SELECT title FROM wiki_pages WHERE slug = ?1 AND archived_at IS NULL AND unpublished = 0`
		)
			.bind(slug)
			.first<{ title: string }>();
		if (!guide) return fail(400, { message: 'Pick a guide first.' });
		await handleMiss(env.DB, {
			norm: field(f, 'miss'),
			how: 'pin',
			ref: `guide:${slug}`,
			by: rota
		});
		return { message: `That search now shows "${guide.title}" first.` };
	},
	startGuide: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'search.manage', url);
		requireCan(locals, 'guides.edit', url);
		const f = await request.formData();
		const words = field(f, 'words').slice(0, 80);
		await handleMiss(env.DB, { norm: field(f, 'miss'), how: 'guide', by: rota });
		redirect(303, `/admin/wiki/new?title=${encodeURIComponent(words)}`);
	},
	ignore: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'search.manage', url);
		await handleMiss(env.DB, {
			norm: field(await request.formData(), 'miss'),
			how: 'ignore',
			by: rota
		});
		return { message: 'Taken off the list.' };
	},
	read: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'search.manage', url);
		const f = await request.formData();
		const keep = field(f, 'keep') === '1';
		await settleRead(env.DB, { id: field(f, 'id'), text: field(f, 'text'), keep }, rota);
		return {
			message: keep ? 'Confirmed. It no longer says it may be wrong.' : 'Left out of search.'
		};
	}
};

export const chatActions = {
	// Layout loads do not guard form actions, so the action checks both capabilities itself.
	unhide: async ({ request, locals, url }: RequestEvent) => {
		requireCan(locals, 'chat.oversee', url);
		requireCan(locals, 'chat.moderate', url);
		const id = Number((await request.formData()).get('id'));
		if (!Number.isInteger(id) || id <= 0)
			return fail(400, { problem: 'That message was not found.' });
		const r = await setHidden(env.DB, viewerOf(locals), id, false);
		if (!r.ok) return fail(409, { problem: 'That message is already showing, or has gone.' });
		waitUntil(notifyChat(env, r.roomId, r.rev));
		return { message: 'Showing again. The room sees it as before.' };
	}
};

/** The page's actions: the three old pages' actions under their own names (none clash). */
export const upkeepActions = { ...feedbackActions, ...searchActions, ...chatActions };
