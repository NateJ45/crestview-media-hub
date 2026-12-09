// The "Switching it on" cards on /admin/switches: for each feature that ships off and has a real
// switch checklist, up to three numbered steps (what to do, and the screen to do it
// on). The cards switch nothing on. Whether a card was put away is remembered per person in
// first_run (migration 0029) under the ids below, never in the browser. Pure, no bindings.
import type { PushMode } from './push-rules.js';

// 'setup-forms' and 'setup-emails' had cards until 2026-12-09: both switches are on and their open
// steps were Sheet script steps, gone with the Sheet. The ids stay so stored "Not now" marks still read.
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
					how: 'Ask the leaders about under-18 volunteers first.',
					label: 'Open the switch',
					href: '#push-card',
					done: f.pushKeys && f.pushMode === 'on'
				}
			]
		}
	];
}

/** The cards still to show: not put away, and not every step done. */
export function visibleSetupCards(f: SetupFacts, away: readonly string[]): SetupCardData[] {
	return setupCards(f).filter((c) => !away.includes(c.id) && c.steps.some((s) => !s.done));
}
