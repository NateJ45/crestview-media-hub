// Joining: where "Try a Sunday" and the join form go, the coordinators (first names only)
// and the three facts everyone wants before saying yes.

import { JOIN_FORM_URL } from '../team';

/** The join form's one home is JOIN_FORM_URL in team.ts. */
export const joinFormUrl = JOIN_FORM_URL;

export const coordinators = ['Nathan', 'Josh', 'Leslie'];

/** The Creative team's leads until Hub settings says otherwise ({creativeLeads}, /creative). */
export const creativeLeads = ['Jess', 'Nathan'];

/** "Nathan, Josh or Leslie" */
export function coordinatorList(names: string[] = coordinators): string {
	if (names.length <= 1) return names.join('');
	return names.slice(0, -1).join(', ') + ' or ' + names[names.length - 1];
}

/** Exclusive accordion: tapping the open row closes it, any other row opens alone. */
export function toggleOpen(open: number, tapped: number): number {
	return open === tapped ? -1 : tapped;
}

/** The three things everyone wants to know before saying yes, on every public page. */
export const joinFacts: { label: string; text: string }[] = [
	{
		label: 'What it is',
		text: 'Six jobs on two teams, AV and Creative. No experience needed.'
	},
	{
		label: 'Time it asks',
		text: 'A few Sundays a quarter, one service each time. You pick the Sundays.'
	},
	{
		label: 'How to start',
		text: 'Try one Sunday shadowing someone. Nothing to sign, and no pressure to come back.'
	}
];

/** Where "Try a Sunday" goes: the sign-up form (three fields, stored for the coordinators). */
export const tryHref = '/try';
