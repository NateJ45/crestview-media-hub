// The typing indicator's words and timing (docs/REFERENCE.md "Team chat", "Typing"). Pure, so a spec
// pins them. Nothing about a person ever travels on the socket: a typing signal is only
// {type:'typing', room}; who is typing comes back from the hub's presence door as first names,
// for the people the asker may already see in that room.

/** A person who keeps typing says so at most this often. */
export const TYPING_SEND_MS = 5_000;
/** The line clears this long after the last key (or at once when the message is sent). */
export const TYPING_CLEAR_MS = 8_000;
/** The hub counts a person as typing a little longer than the clear time, for slow answers. */
export const TYPING_HOLD_MS = 10_000;
/** From this many people the line stops naming them. */
export const TYPING_NAMED_MAX = 3;

/** "Sam is typing", "Sam and Pat are typing", "Sam, Pat and Jordan are typing", else "Several people are typing". */
export function typingWords(names: readonly string[]): string {
	const list = names.map((n) => n.trim()).filter(Boolean);
	if (!list.length) return '';
	if (list.length > TYPING_NAMED_MAX) return 'Several people are typing';
	if (list.length === 1) return `${list[0]} is typing`;
	return `${list.slice(0, -1).join(', ')} and ${list.at(-1)} are typing`;
}

/** Should a key press send the signal now? At most once every `TYPING_SEND_MS`. */
export const shouldSendTyping = (lastSentAt: number | null, now: number): boolean =>
	lastSentAt === null || now - lastSentAt >= TYPING_SEND_MS;

/** Is a stored typing moment still fresh (an ISO time from the hub's own clock)? */
export function stillTyping(at: string | null | undefined, now: Date): boolean {
	if (!at) return false;
	const t = Date.parse(at);
	return Number.isFinite(t) && now.getTime() - t < TYPING_HOLD_MS && t <= now.getTime() + 2_000;
}

/** The one frame a screen sends on its socket: a room id, nothing else. */
export const typingFrame = (room: string): string => JSON.stringify({ type: 'typing', room });
