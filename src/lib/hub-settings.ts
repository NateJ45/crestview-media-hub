// Hub settings: the small things a coordinator may change without a developer. One
// `documents` row (kind `settings`, slug `hub`), meta only. The code constants stay as the
// defaults, so an unsaved, missing or invalid document never empties a screen.
// Pure: the server reads and saves (`server/hub-settings.ts`), this decides what is valid.
import {
	creativeLeads as creativeLeadsDefault,
	worshipLeads as worshipLeadsDefault
} from '#lib/content/involved.js';
import { orderChecked } from '#lib/content/order.js';
import { liveEmbedUrl as LIVE_EMBED_URL, subsplash } from '#lib/content/hub.js';
import { TRAINER_CHECKED } from '#lib/trainers.js';
import { PANEL_IDS, panelCheckedKey, type PanelId } from '#lib/panels/index.js';
import { CASCADE_HOURS_DEFAULT, isCascadeHours } from '#lib/cover-cascade.js';
import { isLateHour, LATE_HOUR } from '#lib/order-late.js';

export const SETTINGS_KIND = 'settings';
export const SETTINGS_SLUG = 'hub';
export const SETTINGS_TITLE = 'Hub settings';

/** Who leads the Creative team (photo and video), first names only: the /creative page names
 * them where other pages name the coordinators ({creativeLeads}). Not on the Sheet's Setup tab. */
export const CREATIVE_LEADS_DEFAULT = creativeLeadsDefault;
export const CREATIVE_LEADS_MAX = 4;
/** Who leads the worship team, first names only: the public /worship page names them ({worshipLeads}). */
export const WORSHIP_LEADS_DEFAULT = worshipLeadsDefault;
/** The most leader photos kept (every coordinator and Creative lead fits easily). */
export const LEADER_PHOTOS_MAX = 12;
/** A library picture reference, `media:<id>` (the media library's id shape). */
export const isLeaderPhotoRef = (v: unknown): v is string =>
	typeof v === 'string' && /^media:[a-z0-9][a-z0-9-]{0,63}$/.test(v);
/** A first name a person typed: letters, spaces, hyphens and apostrophes, up to 30 characters. */
export const isFirstName = (v: unknown): v is string =>
	typeof v === 'string' && /^[\p{L}][\p{L} '’-]{0,29}$/u.test(v.trim());
/** "Jess, Nathan" (or "Jess and Nathan") as a clean list of names; [] if any is not a name. */
export function parseLeads(text: string): string[] {
	const names = text
		.split(/,|\band\b|&/i)
		.map((n) => n.trim())
		.filter(Boolean);
	return names.every(isFirstName) ? names : [];
}

/** The longest a link may be. */
export const LINK_MAX = 500;

const TRAINER_CHECKED_KEYS = ['desk', 'slides', 'stream', 'order'] as const;
/** A panel trainer's mark is `panel-<id>` (src/lib/panels, docs/REFERENCE.md "Panel trainers"). */
export type PanelCheckedKey = `panel-${PanelId}`;
export type CheckedKey = (typeof TRAINER_CHECKED_KEYS)[number] | PanelCheckedKey;
export const PANEL_CHECKED_KEYS: readonly PanelCheckedKey[] = PANEL_IDS.map(panelCheckedKey);
export const CHECKED_KEYS: readonly CheckedKey[] = [...TRAINER_CHECKED_KEYS, ...PANEL_CHECKED_KEYS];
export const LINK_KEYS = ['liveEmbedUrl'] as const;
export type LinkKey = (typeof LINK_KEYS)[number];

/** Voice minutes a month (participant-minutes): far under the SFU's free egress for audio. */
export const VOICE_CAP_DEFAULT = 20000;
export const VOICE_CAP_MIN = 0;
export const VOICE_CAP_MAX = 200000;
export const isVoiceCap = (v: unknown): v is number =>
	typeof v === 'number' && Number.isInteger(v) && v >= VOICE_CAP_MIN && v <= VOICE_CAP_MAX;

/** Chat AI helpers (server/chat-ai.ts): the hub-wide cost ceiling a day, in US cents, and each person's requests a day. */
export const AI_CENTS_DEFAULT = 25;
export const AI_CENTS_MAX = 2000;
export const isAiCents = (v: unknown): v is number =>
	typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= AI_CENTS_MAX;
export const AI_PERSON_DEFAULT = 8;
export const AI_PERSON_MAX = 100;
export const isAiPerson = (v: unknown): v is number =>
	typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= AI_PERSON_MAX;

export interface HubSettings {
	/** The Watch page's player (the Subsplash "Upcoming Live Stream" embed address). */
	liveEmbedUrl: string;
	/** True once a coordinator has checked the words at the booth ("Being checked" goes). */
	checked: Record<CheckedKey, boolean>;
	/** The youth Instagram and TikTok account on the social desk (off until leadership approves). */
	youthAccount: boolean;
	/** Teams decide what people see first (docs/TEAMS-PLAN.md, nav focus and home base). Off by default. */
	teamFocus: boolean;
	/** "Ask in turn": the hub asks the cover list one person at a time (cover-cascade.ts). Off by default. */
	coverCascade: boolean;
	/** The worship band rota (server/band-rota.ts). Off by default; off means nobody is on the band rota. */
	bandRota: boolean;
	/** Team chat: rooms and "Talk about this" threads (docs/CHAT-PLAN.md). Off by default; off is a 404. */
	teamChat: boolean;
	/** Under-18s in chat. Off by default: a young person is in no room or thread until the church agrees. */
	chatMinors: boolean;
	/** GIF search in chat: typed words go to Giphy, ratings locked to G (docs/CHAT-PLAN.md step 6). Needs teamChat and the GIPHY_API_KEY secret. Off by default. */
	gifSearch: boolean;
	/** Direct messages between adults in chat (docs/CHAT-PLAN.md "DMs and presence choices"). Leaders cannot read them; under-18s are never in them. Needs teamChat. Off by default; off is a 404. */
	chatDirect: boolean;
	/** Voice rooms in chat (Cloudflare Realtime SFU, server/chat-voice.ts). Needs teamChat and both REALTIME_SFU_* secrets. Off by default; off is a 404. */
	chatVoice: boolean;
	/** Chat build C: rooms that make themselves, hub lines, the Hub bot and the Slack-style tools (docs/CHAT-NEXT-PLAN.md sections 2, 2b, 2c, 4, 7). Needs teamChat. Off by default. */
	chatHubRooms: boolean;
	/** AI helpers in chat (@Hub, Catch me up, guide drafts, panic card pick, brief helper; server/chat-ai.ts). Needs teamChat and the ANTHROPIC_API_KEY secret. Off by default; off is a 404. */
	chatAi: boolean;
	/** The most the AI helpers may cost the church in a day, in US cents (estimated from fixed per-helper weights). */
	chatAiDailyCents: number;
	/** The most AI requests one person may make in a day. */
	chatAiPersonLimit: number;
	/** Participant-minutes of voice a calendar month before voice rests until the 1st. */
	voiceMinutesCap: number;
	/** Hours each person gets to answer in turn (shorter when the Sunday is close). */
	coverCascadeHours: number;
	/** The hour the evening before a service after which a change to its order is late (order-late.ts). */
	orderLateHour: number;
	/** Subsplash sermons and live times on /watch (subsplash.ts). Also needs the Worker secrets. Off by default. */
	subsplashFeed: boolean;
	/** The Creative team's leads, first names (CREATIVE_LEADS_DEFAULT until someone saves). */
	creativeLeads: string[];
	/** The worship team's leaders, first names (WORSHIP_LEADS_DEFAULT until someone saves). */
	worshipLeads: string[];
	/** A face beside each leader's name on the public pages ("Who to look for"): first name to a
	 * library picture (`media:<id>`). A name with none draws the panel. Shown only when public ready. */
	leaderPhotos: Record<string, string>;
}

export const HUB_SETTINGS_DEFAULTS: HubSettings = {
	liveEmbedUrl: LIVE_EMBED_URL ?? subsplash.liveUrl,
	checked: {
		desk: TRAINER_CHECKED.desk,
		slides: TRAINER_CHECKED.slides,
		stream: TRAINER_CHECKED.stream,
		order: orderChecked,
		...(Object.fromEntries(PANEL_CHECKED_KEYS.map((k) => [k, false])) as Record<
			PanelCheckedKey,
			boolean
		>)
	},
	youthAccount: false,
	teamFocus: false,
	coverCascade: false,
	bandRota: false,
	teamChat: false,
	chatMinors: false,
	gifSearch: false,
	chatDirect: false,
	chatVoice: false,
	chatHubRooms: false,
	chatAi: false,
	chatAiDailyCents: AI_CENTS_DEFAULT,
	chatAiPersonLimit: AI_PERSON_DEFAULT,
	voiceMinutesCap: VOICE_CAP_DEFAULT,
	coverCascadeHours: CASCADE_HOURS_DEFAULT,
	orderLateHour: LATE_HOUR.usual,
	subsplashFeed: false,
	creativeLeads: CREATIVE_LEADS_DEFAULT,
	worshipLeads: WORSHIP_LEADS_DEFAULT,
	// The leaders' headshots, cropped to faces and imported 2026-12-04 (release: Nathan).
	leaderPhotos: {
		Jess: 'media:leader-jess',
		Josh: 'media:leader-josh',
		Leslie: 'media:leader-leslie',
		Nathan: 'media:leader-nathan'
	}
};

/** Plain names for the screen and its messages. */
export const LINK_LABELS: Record<LinkKey, string> = {
	liveEmbedUrl: 'Watch page player'
};
export const CHECKED_LABELS: Record<CheckedKey, string> = {
	desk: 'Sound desk trainer',
	slides: 'Slides trainer',
	stream: 'Stream trainer',
	order: 'The usual order of service',
	'panel-atem-sdi-pro-iso': 'Live production switcher trainer'
};

/** A link a person typed: web addresses only. */
export function isWebLink(v: unknown): v is string {
	if (typeof v !== 'string') return false;
	const s = v.trim();
	if (!s || s.length > LINK_MAX || /\s/.test(s)) return false;
	if (!/^https?:\/\//i.test(s)) return false;
	try {
		return Boolean(new URL(s).hostname);
	} catch {
		return false;
	}
}

const obj = (v: unknown): Record<string, unknown> =>
	v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

const goodLeads = (v: unknown): v is string[] =>
	Array.isArray(v) && v.length > 0 && v.length <= CREATIVE_LEADS_MAX && v.every(isFirstName);

/** The saved meta over the defaults; anything unknown or invalid falls back field by field. */
export function mergeHubSettings(meta: unknown): HubSettings {
	const m = obj(meta);
	const c = obj(m.checked);
	const d = HUB_SETTINGS_DEFAULTS;
	const link = (k: LinkKey) => (isWebLink(m[k]) ? (m[k] as string).trim() : d[k]);
	const mark = (k: CheckedKey) => (typeof c[k] === 'boolean' ? (c[k] as boolean) : d.checked[k]);
	return {
		liveEmbedUrl: link('liveEmbedUrl'),
		checked: Object.fromEntries(CHECKED_KEYS.map((k) => [k, mark(k)])) as Record<
			CheckedKey,
			boolean
		>,
		youthAccount: typeof m.youthAccount === 'boolean' ? m.youthAccount : false,
		teamFocus: typeof m.teamFocus === 'boolean' ? m.teamFocus : false,
		coverCascade: typeof m.coverCascade === 'boolean' ? m.coverCascade : false,
		bandRota: m.bandRota === true,
		teamChat: typeof m.teamChat === 'boolean' ? m.teamChat : false,
		chatMinors: typeof m.chatMinors === 'boolean' ? m.chatMinors : false,
		gifSearch: typeof m.gifSearch === 'boolean' ? m.gifSearch : false,
		chatDirect: typeof m.chatDirect === 'boolean' ? m.chatDirect : false,
		chatVoice: typeof m.chatVoice === 'boolean' ? m.chatVoice : false,
		chatHubRooms: typeof m.chatHubRooms === 'boolean' ? m.chatHubRooms : false,
		chatAi: typeof m.chatAi === 'boolean' ? m.chatAi : false,
		chatAiDailyCents: isAiCents(m.chatAiDailyCents) ? m.chatAiDailyCents : AI_CENTS_DEFAULT,
		chatAiPersonLimit: isAiPerson(m.chatAiPersonLimit) ? m.chatAiPersonLimit : AI_PERSON_DEFAULT,
		voiceMinutesCap: isVoiceCap(m.voiceMinutesCap) ? m.voiceMinutesCap : VOICE_CAP_DEFAULT,
		coverCascadeHours: isCascadeHours(m.coverCascadeHours)
			? m.coverCascadeHours
			: CASCADE_HOURS_DEFAULT,
		orderLateHour: isLateHour(m.orderLateHour) ? m.orderLateHour : LATE_HOUR.usual,
		subsplashFeed: typeof m.subsplashFeed === 'boolean' ? m.subsplashFeed : false,
		creativeLeads: goodLeads(m.creativeLeads)
			? m.creativeLeads.map((n) => n.trim())
			: d.creativeLeads,
		worshipLeads: goodLeads(m.worshipLeads) ? m.worshipLeads.map((n) => n.trim()) : d.worshipLeads,
		leaderPhotos: cleanLeaderPhotos(m.leaderPhotos) ?? d.leaderPhotos
	};
}

/**
 * Leader photos as saved: first name to `media:<id>`. Keeps the good pairs (a stored copy with
 * one bad pair still shows the rest); null when it is not a list of pairs at all.
 */
function cleanLeaderPhotos(v: unknown): Record<string, string> | null {
	if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
	const out: Record<string, string> = {};
	for (const [name, ref] of Object.entries(v as Record<string, unknown>).slice(
		0,
		LEADER_PHOTOS_MAX
	))
		if (isFirstName(name) && isLeaderPhotoRef(ref)) out[name.trim()] = ref;
	return out;
}

/** One problem, beside its field (`field` is the form field name; '' = about the whole form). */
export type SettingsProblem = { field: string; message: string };

/** Checks what the form sent. Returns the clean settings, or the problems to show. */
export function validateHubSettings(
	input: unknown
): { ok: true; settings: HubSettings } | { ok: false; problems: SettingsProblem[] } {
	const m = obj(input);
	const c = obj(m.checked);
	const problems: SettingsProblem[] = [];
	const links = {} as Record<LinkKey, string>;
	for (const k of LINK_KEYS) {
		const raw = typeof m[k] === 'string' ? (m[k] as string).trim() : '';
		if (!raw) problems.push({ field: k, message: 'Paste the link.' });
		else if (raw.length > LINK_MAX)
			problems.push({ field: k, message: `Keep the link under ${LINK_MAX} characters.` });
		else if (!isWebLink(raw))
			problems.push({
				field: k,
				message: 'Use a web address that starts with https:// and has no spaces.'
			});
		else links[k] = raw;
	}
	const checked = {} as Record<CheckedKey, boolean>;
	for (const k of CHECKED_KEYS) {
		if (typeof c[k] !== 'boolean')
			problems.push({ field: `checked.${k}`, message: 'Choose yes or no.' });
		else checked[k] = c[k] as boolean;
	}
	if (typeof m.youthAccount !== 'boolean')
		problems.push({ field: 'youthAccount', message: 'Choose yes or no.' });
	if (typeof m.teamFocus !== 'boolean')
		problems.push({ field: 'teamFocus', message: 'Choose yes or no.' });
	if (typeof m.coverCascade !== 'boolean')
		problems.push({ field: 'coverCascade', message: 'Choose yes or no.' });
	if (typeof m.teamChat !== 'boolean')
		problems.push({ field: 'teamChat', message: 'Choose yes or no.' });
	if (typeof m.chatMinors !== 'boolean')
		problems.push({ field: 'chatMinors', message: 'Choose yes or no.' });
	if (typeof m.gifSearch !== 'boolean')
		problems.push({ field: 'gifSearch', message: 'Choose yes or no.' });
	if (typeof m.chatDirect !== 'boolean')
		problems.push({ field: 'chatDirect', message: 'Choose yes or no.' });
	if (typeof m.subsplashFeed !== 'boolean')
		problems.push({ field: 'subsplashFeed', message: 'Choose yes or no.' });
	if (typeof m.chatVoice !== 'boolean')
		problems.push({ field: 'chatVoice', message: 'Choose yes or no.' });
	if (typeof m.chatHubRooms !== 'boolean')
		problems.push({ field: 'chatHubRooms', message: 'Choose yes or no.' });
	if (typeof m.chatAi !== 'boolean')
		problems.push({ field: 'chatAi', message: 'Choose yes or no.' });
	if (!isAiCents(m.chatAiDailyCents))
		problems.push({
			field: 'chatAiDailyCents',
			message: `Give a whole number of cents from 0 to ${AI_CENTS_MAX}.`
		});
	if (!isAiPerson(m.chatAiPersonLimit))
		problems.push({
			field: 'chatAiPersonLimit',
			message: `Give a whole number from 0 to ${AI_PERSON_MAX}.`
		});
	if (!isVoiceCap(m.voiceMinutesCap))
		problems.push({
			field: 'voiceMinutesCap',
			message: `Give a whole number of minutes from ${VOICE_CAP_MIN} to ${VOICE_CAP_MAX}.`
		});
	if (!isCascadeHours(m.coverCascadeHours))
		problems.push({
			field: 'coverCascadeHours',
			message: 'Give a whole number of hours from 1 to 48.'
		});
	if (m.orderLateHour !== undefined && !isLateHour(m.orderLateHour))
		problems.push({
			field: 'orderLateHour',
			message: `Give an hour from ${LATE_HOUR.min} to ${LATE_HOUR.max}. 18 is 6pm.`
		});
	if (!goodLeads(m.creativeLeads))
		problems.push({
			field: 'creativeLeads',
			message: `Type 1 to ${CREATIVE_LEADS_MAX} first names with commas between, like "Jess, Nathan".`
		});
	if (m.worshipLeads !== undefined && !goodLeads(m.worshipLeads))
		problems.push({
			field: 'worshipLeads',
			message: `Type 1 to ${CREATIVE_LEADS_MAX} first names with commas between, like "Leslie".`
		});
	const leaderPhotos = cleanLeaderPhotos(m.leaderPhotos ?? {});
	if (!leaderPhotos || Object.keys(leaderPhotos).length !== Object.keys(obj(m.leaderPhotos)).length)
		problems.push({ field: 'leaderPhotos', message: 'Choose each picture from the library.' });
	if (problems.length) return { ok: false, problems };
	return {
		ok: true,
		settings: {
			liveEmbedUrl: links.liveEmbedUrl,
			checked,
			youthAccount: m.youthAccount as boolean,
			teamFocus: m.teamFocus as boolean,
			coverCascade: m.coverCascade as boolean,
			bandRota: m.bandRota === true,
			teamChat: m.teamChat as boolean,
			chatMinors: m.chatMinors as boolean,
			gifSearch: m.gifSearch as boolean,
			chatDirect: m.chatDirect as boolean,
			chatVoice: m.chatVoice as boolean,
			chatHubRooms: m.chatHubRooms as boolean,
			chatAi: m.chatAi as boolean,
			chatAiDailyCents: m.chatAiDailyCents as number,
			chatAiPersonLimit: m.chatAiPersonLimit as number,
			voiceMinutesCap: m.voiceMinutesCap as number,
			coverCascadeHours: m.coverCascadeHours as number,
			orderLateHour: isLateHour(m.orderLateHour) ? m.orderLateHour : LATE_HOUR.usual,
			subsplashFeed: m.subsplashFeed as boolean,
			creativeLeads: (m.creativeLeads as string[]).map((n) => n.trim()),
			worshipLeads: goodLeads(m.worshipLeads)
				? (m.worshipLeads as string[]).map((n) => n.trim())
				: WORSHIP_LEADS_DEFAULT,
			leaderPhotos: leaderPhotos ?? {}
		}
	};
}

/** Is the youth account switched on? The one question every youth screen asks. */
export const youthOn = (s: Pick<HubSettings, 'youthAccount'> | null | undefined): boolean =>
	s?.youthAccount === true;

/** Is team chat on? */
/** GIF search needs chat on AND its own switch (the Worker secret is checked where it is used). */
export const gifSearchOn = (
	s: Pick<HubSettings, 'teamChat' | 'gifSearch'> | null | undefined
): boolean => s?.teamChat === true && s?.gifSearch === true;

export const chatDirectOn = (
	s: Pick<HubSettings, 'teamChat' | 'chatDirect'> | null | undefined
): boolean => s?.teamChat === true && s?.chatDirect === true;

/** Voice rooms need chat on AND their own switch (the Realtime secrets are checked where they are used). */
export const chatVoiceOn = (
	s: Pick<HubSettings, 'teamChat' | 'chatVoice'> | null | undefined
): boolean => s?.teamChat === true && s?.chatVoice === true;

/** Build C's made rooms, hub lines and tools: the switch with teamChat. */
export const chatHubOn = (
	s: Pick<HubSettings, 'teamChat' | 'chatHubRooms'> | null | undefined
): boolean => s?.teamChat === true && s?.chatHubRooms === true;
/** The AI helpers need chat on AND their own switch (the API key is checked where it is used). */
export const chatAiOn = (s: Pick<HubSettings, 'teamChat' | 'chatAi'> | null | undefined): boolean =>
	s?.teamChat === true && s?.chatAi === true;

export const teamChatOn = (s: Pick<HubSettings, 'teamChat'> | null | undefined): boolean =>
	s?.teamChat === true;

/** Is team focus on (nav and home ordered by the person's teams)? */
export const teamFocusOn = (s: Pick<HubSettings, 'teamFocus'> | null | undefined): boolean =>
	s?.teamFocus === true;
