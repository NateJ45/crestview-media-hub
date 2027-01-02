// What a coordinator may change on the Roster and Setup from the hub (contract 1.8). Pure: the
// server (server/roster-setup.ts) and the two pages read the same lists. Phones, the Roster
// notes, the coordinators and the extra recipients are not here on purpose: they stay in the
// Sheet.
import { byServiceTime } from './service-sort.js';
import { SERVICE_KEYS, serviceName } from './catalog.js';
import type { SetupKey } from './rota-types.js';

export const ROSTER_FIELDS = [
	'status',
	'until',
	'email',
	'services',
	'maxPerMonth',
	'getsRota',
	'creativeRota'
] as const;
export type RosterField = (typeof ROSTER_FIELDS)[number];

export const ROSTER_FIELD_WORDS: Record<RosterField, string> = {
	status: 'Status',
	until: 'Last Sunday on the schedule',
	email: 'Email',
	services: 'Services',
	maxPerMonth: 'Most a month',
	getsRota: 'Gets the weekly email',
	creativeRota: 'Creative schedule (Photo and Video)'
};

/** What is wrong with a typed address, in plain words; null for a whole one, and for none. */
export const emailSlip = (v: string): string | null =>
	v.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())
		? 'Enter the whole address, like name@example.com.'
		: null;

/** What the schedule calls a new person: the first name, or with as much of the last name as tells them
 *  from everybody else ("Robin T", then "Robin Ta"). '' where only another name would. */
export function scheduleName(full: string, taken: Iterable<string>): string {
	const used = new Set([...taken].map((n) => n.trim().toLowerCase()));
	const parts = full.trim().split(/\s+/).filter(Boolean);
	if (!parts.length) return '';
	const last = parts.length > 1 ? [...parts[parts.length - 1]] : [];
	const names = [parts[0], ...last.map((_, i) => `${parts[0]} ${last.slice(0, i + 1).join('')}`)];
	return names.find((n) => !used.has(n.toLowerCase())) ?? '';
}

/** Roster S "Creative rota" (contract 1.10): the Sheet holds 'Yes' or blank. */
export const CREATIVE_ROTA_YES = 'Yes';

export const ROSTER_STATUSES = ['On rota', 'Not on rota'] as const;
/** The stored status as the answer to "On the schedule". */
export const STATUS_WORDS: Record<(typeof ROSTER_STATUSES)[number], string> = {
	'On rota': 'Yes',
	'Not on rota': 'No'
};

export const SETUP_KEYS: readonly SetupKey[] = [
	'service1Before',
	'service1After',
	'service2Before',
	'service2After',
	'swapDate'
];

export const SETUP_WORDS: Record<SetupKey, string> = {
	service1Before: 'First service before the swap',
	service1After: 'First service after the swap',
	service2Before: 'Second service before the swap',
	service2After: 'Second service after the swap',
	swapDate: 'Swap date'
};

/**
 * What the services dropdown on the Roster says for a service value ("Traditional" is
 * "Traditional only"). The stored values keep the permanent words; people see today's names.
 */
export function servicesLabel(value: string): string {
	if (!value || value === 'Both') return 'Both services';
	const backup = /^(.+), (.+) backup$/.exec(value);
	if (backup && isService(backup[1]) && isService(backup[2]))
		return `Mainly ${serviceName(backup[1])}, ${serviceName(backup[2])} only in an emergency`;
	return isService(value) ? `${serviceName(value)} only` : value;
}

/**
 * The Roster's service choices as a menu lists them: both, then one service only, then one with the
 * other as a backup, the earlier service first each time. The values are the stored ones, untouched.
 */
export function servicesInOrder(values: readonly string[]): string[] {
	const byTime = byServiceTime();
	const kind = (v: string) => (!v || v === 'Both' ? 0 : v.includes(', ') ? 2 : 1);
	return values.toSorted((a, b) => kind(a) - kind(b) || byTime(a.split(', ')[0], b.split(', ')[0]));
}

const isService = (v: string) => Object.hasOwn(SERVICE_KEYS, v);
