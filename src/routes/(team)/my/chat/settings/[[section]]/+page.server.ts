// Chat settings (build A1, docs/REFERENCE.md "Team chat", DESIGN.md "Chat settings"): one full-screen page,
// opened from the cog in the rail's user panel. The person's own choices (Privacy and DMs,
// Notifications, Appearance, Accessibility) save through /my/chat/me as they change; the leaders'
// parts (Overview, Rooms, Emoji, GIF shelf, Moderation, Voice cap) are the shared actions in
// server/chat-manage.ts, each re-checked there. The chat layout above has already checked the
// switch, `chat.read` and the under-18 rule; a leaders' section anyone else asks for is a 404.
import { error, fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { sectionOf } from '#lib/chat-prefs.js';
import { chatHubOn, chatVoiceOn } from '#lib/hub-settings.js';
import { LINE_KINDS } from '#lib/chat-hub.js';
import {
	chatStorage,
	listRooms,
	moderationSummary,
	roomPrefsFor,
	viewerOf
} from '#lib/server/chat.js';
import {
	archiveWorkflow,
	createHook,
	createWorkflow,
	linesOff,
	listHooks,
	listWorkflows,
	revokeHook,
	setLineKind
} from '#lib/server/chat-hub.js';
import { requireCan } from '#lib/server/guards.js';
import { manageActions, manageData, mayManageChat } from '#lib/server/chat-manage.js';
import { monthUsage } from '#lib/server/chat-voice.js';
import { getHubSettings } from '#lib/server/hub-settings.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	const key = params.section;
	const section = key ? sectionOf(key) : undefined;
	if (key && !section) error(404, 'Not found');
	const viewer = viewerOf(locals);
	const manage = mayManageChat(locals);
	const moderate = can(locals.roles, 'chat.moderate');
	// Which leaders' sections this person sees: Rooms and Overview for anyone who manages rooms,
	// the shelf, Moderation and Voice cap for leaders (`chat.moderate`).
	const leaders = {
		overview: manage,
		rooms: manage,
		emoji: moderate,
		gifs: moderate,
		moderation: moderate,
		voicecap: moderate,
		hub: can(locals.roles, 'chat.oversee')
	} as Record<string, boolean>;
	if (section?.group === 'leaders' && !leaders[section.key]) error(404, 'Not found');

	const want = section?.key ?? '';
	const [roomPrefs, managed, moderation, voiceCap, hubTools] = await Promise.all([
		want === 'notifications' ? roomPrefsFor(env.DB, viewer) : null,
		['overview', 'rooms', 'emoji', 'gifs'].includes(want) ? manageData(locals) : null,
		want === 'moderation'
			? Promise.all([moderationSummary(env.DB, viewer), chatStorage(env.DB)]).then(
					([m, storage]) => (m ? { ...m, storage } : null)
				)
			: null,
		want === 'voicecap'
			? getHubSettings(env.DB).then(async (s) => ({
					on: chatVoiceOn(s),
					cap: s.voiceMinutesCap,
					...(await monthUsage(env.DB))
				}))
			: null,
		want === 'hub' ? hubToolsData(viewer) : null
	]);
	return {
		section: want,
		leaders,
		oversee: can(locals.roles, 'chat.oversee'),
		roomPrefs,
		managed,
		moderation,
		voiceCap,
		hubTools
	};
};

/** The leaders' Hub lines and tools section: kinds on or off, webhooks, workflows, and the rooms to pick. */
async function hubToolsData(viewer: ReturnType<typeof viewerOf>) {
	const [s, off, hooks, workflows, list] = await Promise.all([
		getHubSettings(env.DB),
		linesOff(env.DB),
		listHooks(env.DB, viewer),
		listWorkflows(env.DB, viewer),
		listRooms(env.DB, viewer)
	]);
	const rooms = (list?.rooms ?? [])
		.filter((r) => !r.id.startsWith('ask:') && r.id !== 'hub:prayer')
		.map((r) => ({ id: r.id, label: r.label }));
	const label = (id: string) => rooms.find((r) => r.id === id)?.label ?? 'A room';
	return {
		on: chatHubOn(s),
		kinds: LINE_KINDS.map((k) => ({ kind: k.kind, label: k.label, on: !off.has(k.kind) })),
		hooks: hooks.map((h) => ({ ...h, roomLabel: label(h.room) })),
		workflows: workflows.map((w) => ({ ...w, roomLabel: label(w.room) })),
		rooms
	};
}

const hubAction =
	(run: (v: ReturnType<typeof viewerOf>, f: FormData) => Promise<unknown>) =>
	async ({ locals, request, url }: { locals: App.Locals; request: Request; url: URL }) => {
		requireCan(locals, 'chat.oversee', url);
		return run(viewerOf(locals), await request.formData());
	};

export const actions: Actions = {
	...manageActions,
	lineKind: hubAction(async (v, f) => {
		const ok = await setLineKind(env.DB, v, f.get('kind'), f.get('on') === '1');
		return ok
			? { form: 'hub', done: 'Saved.' }
			: fail(400, { form: 'hub', problem: 'That did not save.' });
	}),
	hookCreate: hubAction(async (v, f) => {
		const r = await createHook(env.DB, v, f.get('room'), f.get('label'));
		if (!r.ok) return fail(400, { form: 'hub', problem: r.message });
		// Shown ONCE: the hub keeps only a salted hash of the token.
		return { form: 'hub', done: 'Webhook made.', hookUrl: `/api/chat-hook/${r.id}/${r.token}` };
	}),
	hookRevoke: hubAction(async (v, f) =>
		(await revokeHook(env.DB, v, f.get('id')))
			? { form: 'hub', done: 'Revoked. That link no longer posts.' }
			: fail(400, { form: 'hub', problem: 'That webhook is already revoked.' })
	),
	workflowCreate: hubAction(async (v, f) => {
		const r = await createWorkflow(env.DB, v, Object.fromEntries(f));
		return r.ok
			? { form: 'hub', done: 'Workflow saved.' }
			: fail(400, { form: 'hub', problem: r.message });
	}),
	workflowArchive: hubAction(async (v, f) =>
		(await archiveWorkflow(env.DB, v, f.get('id')))
			? { form: 'hub', done: 'Workflow archived.' }
			: fail(400, { form: 'hub', problem: 'That workflow is already archived.' })
	)
};
