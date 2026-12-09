// What a coordinator may change on the Roster and Setup from the hub (contract 1.8). Pure: the
// server (server/roster-setup.ts) and the two pages read the same lists. Phones, the Roster
// notes, the coordinators and the extra recipients are not here on purpose: they stay in the
// Sheet.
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
	until: 'Last Sunday on the rota',
	email: 'Email',
	services: 'Services',
	maxPerMonth: 'Most a month',
	getsRota: 'Gets the rota email',
	creativeRota: 'Creative rota (Photo and Video)'
};

/** Roster S "Creative rota" (contract 1.10): the Sheet holds 'Yes' or blank. */
export const CREATIVE_ROTA_YES = 'Yes';

export const ROSTER_STATUSES = ['On rota', 'Not on rota'] as const;

export const SETUP_KEYS: readonly SetupKey[] = [
	'service1Name',
	'service1Before',
	'service1After',
	'service2Name',
	'service2Before',
	'service2After',
	'swapDate'
];

export const SETUP_WORDS: Record<SetupKey, string> = {
	service1Name: 'First service name',
	service1Before: 'First service before the swap',
	service1After: 'First service after the swap',
	service2Name: 'Second service name',
	service2Before: 'Second service before the swap',
	service2After: 'Second service after the swap',
	swapDate: 'Swap date'
};

/** What the services dropdown on the Roster says for a service value ("Traditional" is "Traditional only"). */
export function servicesLabel(value: string, names: readonly string[]): string {
	if (!value || value === 'Both') return 'Both services';
	if (names.includes(value)) return `${value} only`;
	const m = /^(.+), (.+) backup$/.exec(value);
	if (m && names.includes(m[1]) && names.includes(m[2]))
		return `Mainly ${m[1]}, ${m[2]} only in an emergency`;
	return value;
}
