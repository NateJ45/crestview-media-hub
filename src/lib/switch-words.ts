// The words on /admin/switches: for each hub switch one plain sentence on what changing it does,
// and a small tag saying what kind of reach it has (docs/SWITCH.md is the source). Pure words, no
// state: the page picks the sentence by whether the switch is on. Leaders read these, so "leader",
// never the code word for the role, and nothing here ever switches anything.
import type { PushMode } from './push-rules.js';

export const SWITCH_KEYS = ['push', 'forms', 'emails', 'ask', 'meaning', 'ocr', 'here'] as const;
export type SwitchKey = (typeof SWITCH_KEYS)[number];

export const SWITCH_TAGS = [
	'Sends to phones',
	'Writes to the Sheet',
	'Sends emails',
	'Sends to an outside service',
	'Stays in the hub'
] as const;
export type SwitchTag = (typeof SWITCH_TAGS)[number];

export interface SwitchWords {
	tag: SwitchTag;
	/** Shown while the switch is on. */
	whenOn: string;
	/** Shown while the switch is off (or not set up). */
	whenOff: string;
}

export const SWITCH_WORDS: Record<SwitchKey, SwitchWords> = {
	push: {
		tag: 'Sends to phones',
		whenOn:
			'If you turn this off: nothing is sent to phones and nobody can subscribe. Choices people made stay saved.',
		whenOff:
			'If you turn this on: people who choose it in Settings get a buzz for things that need them, quiet from 9pm to 8am.'
	},
	forms: {
		tag: 'Writes to the Sheet',
		whenOn:
			'If you turn this off: the check-in, training and problem forms go back to the Google Form links. Nothing already sent is lost.',
		whenOff:
			'If you turn this on: people fill in those forms inside the hub, and the answers go to the Sheet the way the Google Forms do.'
	},
	emails: {
		tag: 'Sends emails',
		whenOn:
			'If you turn this off: the rota emails go back to the longer ones the Sheet sent before. Nothing is deleted.',
		whenOff:
			'If you turn this on: the Sheet sends the short emails with one-tap links instead of the longer ones.'
	},
	ask: {
		tag: 'Sends to an outside service',
		whenOn:
			'If you turn this off: the answer card stops writing answers; search still lists the matching pages.',
		whenOff:
			'If you turn this on: each question and the passages that match it go to an outside service, which writes a short answer. It may cost money.'
	},
	meaning: {
		tag: 'Sends to an outside service',
		whenOn:
			'If you turn this off: search matches the words typed only, not the meaning behind them.',
		whenOff:
			'If you turn this on: guide text and each search go to an outside service so search can match by meaning. It may cost money.'
	},
	ocr: {
		tag: 'Sends to an outside service',
		whenOn:
			'If you turn this off: new pictures and scans are no longer read for words; ones already read keep theirs.',
		whenOff:
			'If you turn this on: each uploaded picture or scan goes to an outside service to copy out its words. It may cost money.'
	},
	here: {
		tag: 'Stays in the hub',
		whenOn:
			'If you turn this off: people lose the I\u2019m here button; nothing is deleted and nobody is emailed.',
		whenOff:
			'If you turn this on: people get an I\u2019m here button at the booth. It records in the hub only; the Sheet is not touched.'
	}
};

/** The consequence line for one switch, by whether it is on. */
export function consequenceFor(key: SwitchKey, on: boolean): string {
	const w = SWITCH_WORDS[key];
	return on ? w.whenOn : w.whenOff;
}

/** The ConfirmSheet words for choosing a phone-notification mode. */
export function pushConfirm(mode: PushMode): {
	title: string;
	body: string;
	confirmLabel: string;
} {
	if (mode === 'on')
		return {
			title: 'Turn on notifications to phones',
			body: 'Everyone who has chosen them in Settings can be sent a notice, only for things that need them, quiet from 9pm to 8am. You can switch it off again here.',
			confirmLabel: 'Turn on'
		};
	if (mode === 'test')
		return {
			title: 'Test on my devices',
			body: 'Only your own devices can be sent anything. Nobody else is reached.',
			confirmLabel: 'Start the test'
		};
	return {
		title: 'Turn off notifications to phones',
		body: 'Nothing is sent and nobody can subscribe. What people chose in Settings stays saved, so turning it on again picks up where it was.',
		confirmLabel: 'Turn off'
	};
}

/** The toast words after a Search switch changes, naming the switch. */
export function searchToastWords(title: string, on: boolean): string {
	return `${title}: ${on ? 'switched on' : 'switched off'}.`;
}
