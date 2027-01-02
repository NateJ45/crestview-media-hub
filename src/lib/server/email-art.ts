// The drawing at the top of an email (docs/DESIGN.md "Sketches" and "Emails"), chosen by the
// email's own label. An email that leads with a photograph has none, and neither do sign-in
// emails: they pass no label, and the code comes first. The pictures are static/email/art-*.png
// (scripts/email-art.mjs), a tile that reads the same in a light and a dark inbox.
import type { SketchName } from '#lib/sketches.js';

const BY_LABEL: Record<string, SketchName> = {
	Schedule: 'calendar',
	'My Schedule': 'calendar',
	'This Sunday': 'service',
	'Sunday reminder': 'service',
	'Your month': 'calendar',
	'Order of service': 'service',
	Cover: 'badge',
	'Cover needed': 'badge',
	'Open jobs': 'badge',
	'Jobs filled': 'clipboard',
	Swap: 'calendar',
	'Swap a Sunday': 'calendar',
	'Team news': 'envelope',
	Music: 'music',
	Choir: 'music',
	'Worship band': 'band',
	Academy: 'book',
	Learning: 'book',
	'Brush up': 'book',
	'Your progress': 'certificate',
	Meeting: 'bubbles',
	Gear: 'toolbox',
	Kit: 'case',
	Shoot: 'photo',
	Shoots: 'photo',
	'Creative week': 'photo',
	'Creative team': 'photo',
	'Creative leaders': 'photo',
	Event: 'calendar',
	Events: 'calendar',
	Welcome: 'door',
	'First Sunday': 'door',
	'Try a Sunday': 'door',
	'Monday summary': 'clipboard',
	Leaders: 'clipboard',
	'Thank you': 'certificate'
};

/** The drawing for a label; a new or unlisted label gets the envelope. None without a label. */
export const artForLabel = (label: string | undefined): SketchName | null =>
	label ? (BY_LABEL[label] ?? (/ leaders$/.test(label) ? 'bubbles' : 'envelope')) : null;
