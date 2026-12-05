// Module 11, Chat: what is waiting for the person in the team chat, as counts and links (their own
// mentions, replies and direct messages, each already through their level and mutes) plus the newest
// announcement in a room they can open. Null when there is nothing to say: never a zero tile, never a
// "you have nothing" line. First names and words only; never pushed (it is the home card, not an alert).
// Not drawn during a live run (the loader skips it). Pure.
import type { ModuleDef } from './types.js';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const chat: ModuleDef = {
	id: 'chat',
	build({ data }) {
		const c = data.chat;
		if (!c || data.live) return null;
		const phrases = [
			c.mentions > 0 ? plural(c.mentions, 'mention', 'mentions') : null,
			c.replies > 0 ? plural(c.replies, 'reply', 'replies') : null,
			c.dms > 0 ? plural(c.dms, 'direct message', 'direct messages') : null
		].filter((p): p is string => !!p);
		if (!phrases.length && !c.announcement) return null;
		return { kind: 'chat', phrases, announcement: c.announcement, href: c.href };
	}
};
