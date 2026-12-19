// One Hub setting at a time (docs/ADMIN-RETHINK-PLAN.md, Setup): the Hub settings page saves
// each switch, number or name list the moment it changes and offers Undo, instead of one Save
// for the whole page. This module is pure: which keys a person may change, how a posted value
// is read, and what the toast says. The action (`?/set` on /admin/content/settings) merges the
// one value into what is saved now and runs the same `validateHubSettings` as before.
import type { Capability } from './capabilities.js';
import {
	CHECKED_KEYS,
	CHECKED_LABELS,
	parseLeads,
	validateHubSettings,
	type CheckedKey,
	type HubSettings
} from './hub-settings.js';

type Kind = 'bool' | 'number' | 'link' | 'names' | 'photos';
interface Spec {
	kind: Kind;
	label: string;
	/** A second capability on top of `settings.edit`. */
	cap?: Capability;
}

/** The leaders' switches (`settings.safeguarding`): the same list the old Save kept as saved. */
const LEAD: Capability = 'settings.safeguarding';

export const SETTING_SPECS = {
	liveEmbedUrl: { kind: 'link', label: 'The Watch page player' },
	subsplashFeed: { kind: 'bool', label: 'Subsplash feed' },
	creativeLeads: { kind: 'names', label: 'Creative team leads' },
	worshipLeads: { kind: 'names', label: 'Worship leaders' },
	leaderPhotos: { kind: 'photos', label: 'Who to look for' },
	teamChat: { kind: 'bool', label: 'Team chat', cap: LEAD },
	chatMinors: { kind: 'bool', label: 'Chat for under 18s', cap: LEAD },
	gifSearch: { kind: 'bool', label: 'GIF search', cap: LEAD },
	chatDirect: { kind: 'bool', label: 'Direct messages', cap: LEAD },
	chatVoice: { kind: 'bool', label: 'Voice rooms', cap: LEAD },
	voiceMinutesCap: { kind: 'number', label: 'Voice minutes a month', cap: LEAD },
	chatHubRooms: { kind: 'bool', label: 'Hub rooms', cap: LEAD },
	chatAi: { kind: 'bool', label: 'AI helpers', cap: LEAD },
	chatAiDailyCents: { kind: 'number', label: 'AI spend a day', cap: LEAD },
	chatAiPersonLimit: { kind: 'number', label: 'AI asks a person a day', cap: LEAD },
	youthAccount: { kind: 'bool', label: 'Youth account', cap: LEAD },
	teamFocus: { kind: 'bool', label: 'Team focus', cap: LEAD },
	bandRota: { kind: 'bool', label: 'Worship band', cap: LEAD },
	coverCascade: { kind: 'bool', label: 'Ask in turn', cap: 'rota.edit' },
	coverCascadeHours: { kind: 'number', label: 'Hours each person gets', cap: 'rota.edit' },
	orderLateHour: { kind: 'number', label: 'When an order change is late', cap: 'worship.manage' }
} as const satisfies Partial<Record<keyof HubSettings, Spec>>;

export type SettingKey = keyof typeof SETTING_SPECS | `checked.${CheckedKey}`;

const isSpecKey = (k: string): k is keyof typeof SETTING_SPECS =>
	Object.prototype.hasOwnProperty.call(SETTING_SPECS, k);
const checkedOf = (k: string): CheckedKey | null => {
	const c = k.startsWith('checked.') ? k.slice('checked.'.length) : '';
	return (CHECKED_KEYS as readonly string[]).includes(c) ? (c as CheckedKey) : null;
};

export const isSettingKey = (k: unknown): k is SettingKey =>
	typeof k === 'string' && (isSpecKey(k) || checkedOf(k) !== null);

function specOf(key: SettingKey): Spec {
	if (isSpecKey(key)) return SETTING_SPECS[key];
	return { kind: 'bool', label: CHECKED_LABELS[checkedOf(key) as CheckedKey] };
}

export const settingLabel = (key: SettingKey): string => specOf(key).label;

/** The capability this key needs beyond `settings.edit`, if any. */
export const settingCap = (key: SettingKey): Capability | undefined => specOf(key).cap;

/** The value as the page posts it: "1"/"0", a number, a link, names with commas, or JSON. */
export function settingValue(s: HubSettings, key: SettingKey): string {
	const c = checkedOf(key);
	if (c) return s.checked[c] ? '1' : '0';
	const v = s[key as keyof typeof SETTING_SPECS];
	if (typeof v === 'boolean') return v ? '1' : '0';
	if (typeof v === 'number') return String(v);
	if (Array.isArray(v)) return v.join(', ');
	if (typeof v === 'string') return v;
	return JSON.stringify(v);
}

export type SetResult =
	{ ok: true; settings: HubSettings; message: string } | { ok: false; message: string };

/** Lay one posted value over what is saved now and check the whole thing as before. */
export function applySetting(before: HubSettings, key: SettingKey, raw: string): SetResult {
	const spec = specOf(key);
	const c = checkedOf(key);
	let value: unknown;
	switch (spec.kind) {
		case 'bool':
			if (raw !== '1' && raw !== '0') return { ok: false, message: 'Pick on or off.' };
			value = raw === '1';
			break;
		case 'number':
			value = raw.trim() === '' ? NaN : Number(raw.trim());
			break;
		case 'link':
			value = raw.trim();
			break;
		case 'names':
			value = parseLeads(raw);
			break;
		case 'photos':
			try {
				value = JSON.parse(raw);
			} catch {
				return { ok: false, message: 'That picture choice did not come through. Try again.' };
			}
			break;
	}
	const next = c
		? { ...before, checked: { ...before.checked, [c]: value } }
		: { ...before, [key]: value };
	const checked = validateHubSettings(next);
	if (!checked.ok) {
		const field = c ? `checked.${c}` : key;
		const p = checked.problems.find((x) => x.field === field) ?? checked.problems[0];
		return { ok: false, message: p.message };
	}
	return { ok: true, settings: checked.settings, message: messageFor(key, raw, spec) };
}

function messageFor(key: SettingKey, raw: string, spec: Spec): string {
	if (spec.kind !== 'bool') return `${spec.label} saved.`;
	if (checkedOf(key))
		return raw === '1' ? `${spec.label}: checked.` : `${spec.label}: being checked.`;
	return raw === '1' ? `${spec.label} is on.` : `${spec.label} is off.`;
}
