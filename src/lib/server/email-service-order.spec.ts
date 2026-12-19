// Every email that names two services of one day names the earlier one first, in the subject, the
// preview line, the HTML and the plain text (Nathan, 2026-12-19). It draws every sample the leaders
// see, then the rota emails for everyone on the fixture rota, before and after the swap date.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setCatalog } from '#lib/catalog.js';
import { readCatalog } from './catalog';
import { memoryD1 } from './d1-sqlite.testutil';
import { loadEmailPreview } from './email-preview-data';
import { SAMPLE_KINDS, sampleMail } from './email-samples';
import { seedRota } from './rota-seed.testutil';

const ORIGIN = 'https://hub.example.test';
/** Where one list ends and the next begins: a date (a date tile is written out first), or the line that lists the day's services. */
const BREAK =
	/((?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}\b|Services:)/;
/** The swap is November 29 on the fixture rota: a November date before it has Traditional first. */
const beforeSwap = (date: string) => /^November (?:\d|1\d|2[0-8])$/.test(date);

const words = (html: string) =>
	html
		.replace(/<(style|head)[\s\S]*?<\/\1>/gi, ' ')
		.replace(/<[^>]+>/g, '\n')
		.replace(/&nbsp;/g, ' ')
		.replace(/\s*\n\s*/g, '\n')
		.replace(/\b(?:SUN|MON|TUE|WED|THU|FRI|SAT)\n(\d{1,2})\nNOV\b/g, 'November $1')
		.replace(/\b(?:SUN|MON|TUE|WED|THU|FRI|SAT)\n(\d{1,2})\n[A-Z]{3}\b/g, 'December $1');

/** The lists of a text that name both services, each with the date it is under. */
function lists(text: string, date = ''): { date: string; part: string }[] {
	const out: { date: string; part: string }[] = [];
	for (const part of text.split(BREAK)) {
		if (part === 'Services:') continue;
		if (BREAK.test(part) && part.length < 20) date = part;
		else if (part.includes('Contemporary') && part.includes('Traditional'))
			out.push({ date, part });
	}
	return out;
}
/** Those with the later service named first. */
const backwards = (text: string, date = '') =>
	lists(text, date).filter(({ date: d, part }) => {
		const contFirst = part.indexOf('Contemporary') < part.indexOf('Traditional');
		return contFirst === beforeSwap(d);
	});

let db: ReturnType<typeof memoryD1>;
beforeEach(async () => {
	db = memoryD1();
	await seedRota(db);
	setCatalog(await readCatalog(db));
});
afterEach(() => setCatalog(null));

describe('services in an email', () => {
	it('would catch the later service first', () => {
		expect(backwards('December 20\nTraditional 11:00 am\nContemporary 9:00 am')).toHaveLength(1);
		expect(backwards('November 22\nContemporary\nTraditional')).toHaveLength(1);
		expect(backwards('December 20: Traditional\nDecember 27: Contemporary')).toEqual([]);
	});

	it.each(SAMPLE_KINDS)('the %s sample has the earlier one first', (kind) => {
		const m = sampleMail(kind, 'sam@example.org', ORIGIN);
		for (const part of [m.subject, m.text, words(m.html ?? '')])
			expect(backwards(part)).toEqual([]);
	});

	it('has samples that name both, so the check above means something', () => {
		const named = SAMPLE_KINDS.filter(
			(k) => lists(sampleMail(k, 'sam@example.org', ORIGIN).text).length
		);
		expect(named).toEqual(expect.arrayContaining(['friday', 'wednesday', 'choir-week']));
	});

	it.each([
		['2026-11-22', 'November 22'],
		['2026-12-06', 'December 6'],
		['2026-12-20', 'December 20']
	])('the rota emails for %s put the earlier one first', async (today, day) => {
		const env = { PUBLIC_ORIGIN: ORIGIN, GO_LINK_SECRET: 'test' } as never;
		const load = (person: string | null, kind: string) =>
			loadEmailPreview(db, env, {
				viewerRota: 'Pat',
				person,
				kind,
				today,
				url: new URL(`${ORIGIN}/admin/emails`),
				now: Date.parse(`${today}T11:00:00Z`)
			});
		const { results } = await db.prepare(`SELECT rota FROM people`).all<{ rota: string }>();
		let seen = 0;
		for (const { rota } of results)
			for (const kind of ['wednesday', 'friday', 'monthly']) {
				const { preview: p } = await load(rota, kind);
				if (!p) continue;
				for (const part of [p.subject, p.preheader, p.text, words(p.html)]) {
					seen += lists(part, day).length;
					expect(backwards(part, day), `${kind} to ${rota}`).toEqual([]);
				}
			}
		expect(seen).toBeGreaterThan(0);
	});
});
