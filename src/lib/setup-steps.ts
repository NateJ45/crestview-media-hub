// The "Switching it on" cards on /admin/switches: for each feature that ships off and has a real
// switch checklist, up to three numbered steps (what to do, and the screen to do it
// on). The cards switch nothing on. Whether a card was put away is remembered per person in
// first_run (migration 0029) under the ids below, never in the browser. Pure, no bindings.
import type { PushMode } from './push-rules.js';

export const SETUP_CARD_IDS = ['setup-push', 'setup-forms', 'setup-emails'] as const;
export type SetupCardId = (typeof SETUP_CARD_IDS)[number];

export const isSetupCardId = (v: unknown): v is SetupCardId =>
	(SETUP_CARD_IDS as readonly unknown[]).includes(v);

/** What the hub can see for itself. A step it cannot see (a Sheet script setting) stays open. */
export interface SetupFacts {
	pushKeys: boolean;
	pushMode: PushMode;
	formsInApp: boolean;
	emailsTried: boolean;
}

export interface SetupStep {
	title: string;
	/** One line. */
	how: string;
	/** The action's words and where it goes. */
	label: string;
	href: string;
	done: boolean;
}

export interface SetupCardData {
	id: SetupCardId;
	title: string;
	lede: string;
	steps: SetupStep[];
}

export function setupCards(f: SetupFacts): SetupCardData[] {
	return [
		{
			id: 'setup-push',
			title: 'Phone notifications',
			lede: 'Built and off. Switch it on in this order, so nobody is sent anything by surprise.',
			steps: [
				{
					title: 'Add the keys',
					how: 'Make the key pair once from your computer (the switch checklist, step B).',
					label: 'See the switch',
					href: '#push-card',
					done: f.pushKeys
				},
				{
					title: 'Test on your own phone',
					how: 'Choose Test on my devices, then Send me a test.',
					label: 'Open the switch',
					href: '#push-card',
					done: f.pushKeys && f.pushMode !== 'off'
				},
				{
					title: 'Turn it on for everyone',
					how: 'Ask the coordinators about under-18 volunteers first.',
					label: 'Open the switch',
					href: '#push-card',
					done: f.pushKeys && f.pushMode === 'on'
				}
			]
		},
		{
			id: 'setup-forms',
			title: 'Forms in the hub',
			lede: 'Switch on check-in, training update and problem report in place of the Google Forms.',
			steps: [
				{
					title: 'Switch on both halves',
					how: "The Sheet script's forms switch first, then the hub's forms switch (the switch checklist, step 4).",
					label: 'Open check-in',
					href: '/my/check-in',
					done: f.formsInApp
				},
				{
					title: 'Send a test of each form',
					how: 'The emails go to the test address only until you remove the test address from the script.',
					label: 'Open the problem form',
					href: '/my/problem',
					done: false
				},
				{
					title: 'Check where the answers land',
					how: 'Rows should appear in the Sheet log tabs, like a form answer would.',
					label: 'See the logs',
					href: '/admin/logs',
					done: false
				}
			]
		},
		{
			id: 'setup-emails',
			title: 'Short emails',
			lede: 'Switch on the shorter Wednesday, Friday and monthly emails, built by the hub.',
			steps: [
				{
					title: 'Read the previews',
					how: 'Each one is built from real rota data. Nothing is sent from here.',
					label: 'Open the previews',
					href: '/admin/emails',
					done: false
				},
				{
					title: 'Try them on yourself',
					how: 'Run the preview functions in the script; each call is logged here.',
					label: 'See the history',
					href: '/admin/emails/history',
					done: f.emailsTried
				},
				{
					title: 'Turn them on for everyone',
					how: 'A reviewed change in the script, not a switch (the switch checklist, step 3).',
					label: 'Change the words',
					href: '/admin/emails/wednesday',
					done: false
				}
			]
		}
	];
}

/** The cards still to show: not put away, and not every step done. */
export function visibleSetupCards(f: SetupFacts, away: readonly string[]): SetupCardData[] {
	return setupCards(f).filter((c) => !away.includes(c.id) && c.steps.some((s) => !s.done));
}
