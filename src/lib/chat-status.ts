// A custom chat status in the person's own words (docs/CHAT-NEXT-PLAN.md section 4, "With build B").
// Pure: the editor and the server (chat-notify.ts `setStatus`) clean with the same rules. Plain text,
// one line, never a date (away dates stay on the Away page), never a link.

export const MAX_STATUS = 60;

export const STATUS_WORDS = {
	long: `Keep it to ${MAX_STATUS} characters.`,
	dates: 'Leave dates out: away dates stay on the Away page.',
	link: 'Leave links out of a status.'
} as const;

const DATE_LIKE =
	/\b(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(t(ember)?)?|oct(ober)?|nov(ember)?|dec(ember)?)\b\s*\d|\b\d{1,2}[/.-]\d{1,2}\b|\b(mon|tues?|wed(nes)?|thu(rs)?|fri|sat(ur)?|sun)(day)?\b.*\b(until|till|back|away|off)\b|\b(until|till|back)\b.*\b\d/i;

/** The status as stored, or why it was refused. */
export function cleanStatus(
	raw: unknown
): { ok: true; status: string } | { ok: false; message: string } {
	if (typeof raw !== 'string') return { ok: true, status: '' };
	const s = raw
		.replace(/[\u0000-\u001f\u007f]/g, ' ') // raw-ok: control characters, not a style
		.replace(/\s+/g, ' ')
		.trim();
	if (s.length > MAX_STATUS) return { ok: false, message: STATUS_WORDS.long };
	if (/https?:|www\./i.test(s)) return { ok: false, message: STATUS_WORDS.link };
	if (DATE_LIKE.test(s)) return { ok: false, message: STATUS_WORDS.dates };
	return { ok: true, status: s };
}
