// The invite band in team emails ("Know someone who'd enjoy this?"): its words and on/off, with
// code defaults (docs/REFERENCE.md "Email controls"). Not in sign-in, enquiry or leaders' alerts.
import type { ShareBlock } from './server/email-kit.js';

export const SHARE_SLUG = 'share';

export interface ShareWords extends ShareBlock {
	on: boolean;
}

export const SHARE_DEFAULTS: ShareWords = {
	on: true,
	heading: "Know someone who'd enjoy this?",
	line: 'Most people join because a friend asked. They can try a Sunday, with no experience needed and no pressure to come back.',
	button: 'Share the invite'
};

export const SHARE_LIMITS = { heading: 80, line: 240, button: 30 };

const clean = (v: unknown, max: number, fallback: string) =>
	String(v ?? '')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, max) || fallback;

/** Anything stored or posted, as words that can be drawn. Blank means the built-in one. */
export function readShare(v: Record<string, unknown> | null | undefined): ShareWords {
	const d = SHARE_DEFAULTS;
	return {
		on: v?.on !== false,
		heading: clean(v?.heading, SHARE_LIMITS.heading, d.heading),
		line: clean(v?.line, SHARE_LIMITS.line, d.line),
		button: clean(v?.button, SHARE_LIMITS.button, d.button)
	};
}
