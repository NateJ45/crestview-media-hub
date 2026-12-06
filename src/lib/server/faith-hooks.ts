// Hook for the chat build (docs/CHAT-NEXT-PLAN.md section 6, "#devotions"): the day's reading as one
// calm line for the #devotions room, once a day, never pushed, people may reply. This file only
// COMPOSES the line from the day's texts; it posts nothing and imports no chat code. The chat
// build wires `postHubLine` to `devotionsLine` later (from the pull, once per church date).
import type { FaithHome } from '#lib/faith/view.js';

export interface DevotionsLine {
	/** The room's key, as the chat build names it. */
	room: 'devotions';
	/** The church date this line is for: the caller posts it at most once per date. */
	date: string;
	/** Plain text, first piece only (a title and a short opening), no Scripture words. */
	text: string;
	/** Where the line's Open goes: the piece it names on the reading page. */
	href: string;
}

/**
 * The day's #devotions line, or null when there is nothing to say. Spurgeon's reference leads (the
 * words are the one place people can read it in full: the hub's reading page), then the week's
 * catechism question. No NIV text here: Scripture stays on the pages that carry Biblica's notice.
 */
export function devotionsLine(f: FaithHome, officeOnFile = false): DevotionsLine | null {
	const d = f.devotional.morning;
	const parts: string[] = [];
	if (d) parts.push(`Morning with Spurgeon${d.ref ? `, ${d.ref}` : ''}.`);
	if (f.catechism) parts.push(`Shorter Catechism, question ${f.catechism.n}: ${f.catechism.q}`);
	if (!parts.length) return null;
	// Deep links: straight to the piece the line names, and to the morning's office when it is on
	// file (the line is posted once, early in the church's day).
	const href = d ? '/my/faith#morning' : '/my/faith#catechism';
	const office = officeOnFile ? ' Morning Prayer: /my/office?office=morning' : '';
	return {
		room: 'devotions',
		date: f.today,
		text: `${parts.join(' ')} Today’s reading: ${href}${office}`,
		href
	};
}
