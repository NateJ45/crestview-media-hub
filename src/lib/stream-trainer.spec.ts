// The stream trainer: the pre-flight order, the far-end delay, the fault responses, the shot
// marks, the check round, the drill's XP place and the page's capability guard.
import { describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import {
	CHECK_QUESTIONS,
	FAR_END,
	FAULTS,
	FINISH,
	MOMENTS,
	ORDER_QUESTIONS,
	PREFLIGHT,
	REGIONS,
	RESPONSES,
	SCENES,
	SETUPS,
	SHOT_ADVICE
} from '#lib/content/stream-trainer.js';
import {
	checkRound,
	farEnd,
	faultsFor,
	judgeResponse,
	judgeShot,
	nextStep,
	orderRight,
	practiceDelay,
	shotQuestion,
	startOrder,
	tapStep,
	watchRound
} from './stream-trainer';
import { DRILL_IDS, drillById, drillsForPath } from '#lib/practice/drills.js';
import { scoreQuestions } from '#lib/practice/which-first.js';
import { PRACTICE_XP } from '#lib/xp.js';

describe('going live', () => {
	const steps = PREFLIGHT.trad;
	it('takes only the next step in order and says calmly what comes first', () => {
		expect(nextStep(steps, [])?.key).toBe('picture');
		const early = tapStep(steps, [], 'start');
		expect(early.ok).toBe(false);
		if (!early.ok) expect(early.line).toMatch(/^First: check the picture\./);
		let done: string[] = [];
		for (const s of steps) {
			const t = tapStep(steps, done, s.key);
			expect(t.ok).toBe(true);
			if (t.ok) done = t.done;
		}
		expect(nextStep(steps, done)).toBeNull();
		expect(tapStep(steps, done, 'picture')).toEqual({ ok: true, done });
		expect(tapStep(steps, [], 'nope').ok).toBe(false);
	});
	it('starts only after picture, sound and the opening card, and checks the far end last', () => {
		for (const setup of SETUPS) {
			const keys = PREFLIGHT[setup.id].map((s) => s.key);
			expect(keys.at(-2)).toBe('start');
			expect(keys.at(-1)).toBe('far-end');
			expect(keys.indexOf('sound')).toBeLessThan(keys.indexOf('start'));
		}
		expect(FINISH.map((s) => s.key)).toEqual(['end-card', 'stop', 'far-end-ended']);
	});
});

describe('the far end', () => {
	const base = { sentAt: 1000, stoppedAt: null, delayMs: 5000 };
	it('arrives late and ends late', () => {
		expect(farEnd({ ...base, sentAt: null, now: 9e9 })).toBe('off');
		expect(farEnd({ ...base, now: 1000 })).toBe('arriving');
		expect(farEnd({ ...base, now: 5999 })).toBe('arriving');
		expect(farEnd({ ...base, now: 6000 })).toBe('live');
		expect(farEnd({ ...base, stoppedAt: 20000, now: 21000 })).toBe('ending');
		expect(farEnd({ ...base, stoppedAt: 20000, now: 25000 })).toBe('ended');
	});
	it('keeps the practice wait short and repeatable', () => {
		for (let seed = 0; seed < 40; seed++) {
			const d = practiceDelay(seed);
			expect(d).toBeGreaterThanOrEqual(FAR_END.practiceMinMs);
			expect(d).toBeLessThanOrEqual(FAR_END.practiceMaxMs);
			expect(practiceDelay(seed)).toBe(d);
		}
	});
});

describe('watching it', () => {
	it('has one right response per fault, and restarting is never it', () => {
		for (const f of FAULTS) {
			expect(RESPONSES.map((r) => r.id)).toContain(f.answer);
			expect(f.answer).not.toBe('restart');
			expect(judgeResponse(f, f.answer)).toEqual({ right: true, lines: [f.why] });
			const wrong = judgeResponse(f, 'restart');
			expect(wrong.right).toBe(false);
			expect(wrong.lines.join(' ')).toMatch(/cuts off everyone at home/);
		}
	});
	it('names the better response after a wrong pick', () => {
		const quiet = FAULTS.find((f) => f.id === 'quiet')!;
		const j = judgeResponse(quiet, 'switch-scene');
		expect(j.lines[1]).toMatch(/^Better: tell the sound desk\./);
	});
	it('keeps camera faults to the Traditional set-up', () => {
		expect(faultsFor('contemp').some((f) => f.picture === 'frozen' || f.picture === 'wrong')).toBe(
			false
		);
		expect(faultsFor('trad').some((f) => f.picture === 'black')).toBe(false);
	});
	it('builds a round that never opens on the all-well moment', () => {
		for (let seed = 0; seed < 50; seed++) {
			for (const s of ['trad', 'contemp'] as const) {
				const r = watchRound(s, seed);
				expect(r).toHaveLength(4);
				expect(r[0].id).not.toBe('fine');
				expect(new Set(r.map((f) => f.id)).size).toBe(4);
			}
		}
	});
});

describe('camera shots', () => {
	it('marks the fit best, the allowed others fine, the rest not', () => {
		const baptism = MOMENTS.find((m) => m.id === 'baptism')!;
		expect(judgeShot(baptism, 'font')).toBe('best');
		expect(judgeShot(baptism, 'wide')).toBe('fine');
		expect(judgeShot(baptism, 'choir')).toBe('not');
	});
	it('only uses scenes that exist', () => {
		const ids = SCENES.map((s) => s.id);
		for (const m of MOMENTS) {
			expect(ids).toContain(m.fit);
			for (const a of m.alsoFine ?? []) expect(ids).toContain(a);
		}
	});
	it('gives the advice about changing on the breath', () => {
		expect(SHOT_ADVICE.join(' ')).toMatch(/never in the middle of a sentence/);
	});
});

describe('check yourself', () => {
	it('makes every question answerable with one clear answer', () => {
		for (let seed = 0; seed < 60; seed++) {
			const round = checkRound(seed);
			expect(round).toHaveLength(5);
			expect(round.filter((q) => q.kind === 'order')).toHaveLength(1);
			for (const q of round) {
				if (q.kind === 'choice') {
					expect(q.answer).toBeGreaterThanOrEqual(0);
					expect(new Set(q.options).size).toBe(q.options.length);
				} else {
					expect(orderRight(q.steps, q.start)).toBe(false);
					expect([...q.start].sort()).toEqual([...q.steps].sort());
				}
			}
		}
	});
	it('never offers a fine-too scene as a wrong shot', () => {
		for (const m of MOMENTS) {
			for (let seed = 0; seed < 10; seed++) {
				const q = shotQuestion(m, seed);
				if (q.kind !== 'choice') throw new Error('shot questions are choices');
				const names = (m.alsoFine ?? []).map((a) => SCENES.find((s) => s.id === a)!.name);
				for (const n of names) expect(q.options).not.toContain(n);
				expect(q.options).toHaveLength(4);
			}
		}
	});
	it('shuffles an order so it starts wrong', () => {
		expect(startOrder(['a', 'b'], 1)).toEqual(['b', 'a']);
	});
	it('includes the three asked-for questions', () => {
		expect(CHECK_QUESTIONS.some((q) => /no sound/.test(q.prompt))).toBe(true);
		expect(ORDER_QUESTIONS.some((q) => /about to start/.test(q.prompt))).toBe(true);
		expect(MOMENTS.some((m) => m.fit === 'font')).toBe(true);
	});
	it('is a practice drill on the stream and camera paths, inside the usual XP', () => {
		expect(DRILL_IDS).toContain('stream-check');
		expect(drillById('stream-check')).toBeTruthy();
		expect(drillsForPath('stream').map((d) => d.id)).toContain('stream-check');
		expect(drillsForPath('camera').map((d) => d.id)).toContain('stream-check');
		// Scores reuse the "Which first?" marks: first pick 100, second 40.
		expect(scoreQuestions([1, 1, 1, 1, 1])).toMatchObject({ score: 100, clean: true });
		expect(scoreQuestions([2, 3]).passed).toBe(false);
		// No XP of its own: a round counts inside the weekly cap like every drill.
		expect(PRACTICE_XP).toEqual({ firstPass: 15, perRound: 5, roundsPerWeek: 3 });
	});
});

describe('the words', () => {
	const all = [
		...SETUPS.flatMap((s) => [s.label, s.service, s.sender, s.next]),
		...Object.values(REGIONS).flatMap((r) =>
			r.flatMap((x) => [x.name, x.what, x.sunday, x.leave ?? ''])
		),
		...SCENES.flatMap((s) => [s.name, s.alt]),
		...Object.values(PREFLIGHT).flatMap((p) => p.flatMap((s) => [s.label, s.why])),
		...FINISH.flatMap((s) => [s.label, s.why]),
		...FAULTS.flatMap((f) => [f.notice, f.why, ...Object.values(f.ifNot ?? {})]),
		...MOMENTS.flatMap((m) => [m.what, m.why]),
		...SHOT_ADVICE,
		...CHECK_QUESTIONS.flatMap((q) => [q.prompt, q.why, ...q.options]),
		...ORDER_QUESTIONS.flatMap((q) => [q.prompt, q.why]),
		FAR_END.realWords
	].filter(Boolean);

	it('holds no keys, addresses, logins or numbers that look like network detail', () => {
		const text = all.join('\n');
		expect(text).not.toMatch(/rtmps?:\/\//i);
		expect(text).not.toMatch(/https?:\/\//i);
		expect(text).not.toMatch(/\b\d{1,3}(\.\d{1,3}){3}\b/);
		expect(text).not.toMatch(/stream key|password|login|@/i);
		expect(text).not.toMatch(/—/);
	});
	it('names no real people (placeholder service only)', () => {
		expect(all.join(' ')).not.toMatch(/\b(Josh|Jess|Nathan|Pastor [A-Z])/);
	});
	it('keeps every sentence short enough to read on a phone', () => {
		for (const line of all) {
			for (const s of line.split(/(?<=[.?!:])\s+/)) {
				expect(s.split(/\s+/).length, s).toBeLessThanOrEqual(26);
			}
		}
	});
});

describe('the page guard', () => {
	const locals = (role: string | null, roles: string[] = role ? [role] : []) =>
		({
			role,
			roles,
			rota: role ? 'Pat' : null,
			user: role ? { id: 'u', email: 'pat@example.com' } : null,
			shared: false
		}) as unknown as App.Locals;
	const thrown = async (fn: () => unknown) => {
		try {
			await fn();
		} catch (e) {
			return e;
		}
		return null;
	};
	const url = (p: string) => new URL(`https://hub.example.org${p}`);

	it('lets the team in and keeps the worship-only readers and the signed out out', async () => {
		const { load } = await import('../routes/(team)/my/learn/stream/+page.server');
		const run = (who: App.Locals, p = '/my/learn/stream') =>
			load({ locals: who, url: url(p) } as never);
		const out = await thrown(() => run(locals(null)));
		expect(isRedirect(out) && out.location).toBe('/sign-in?next=%2Fmy%2Flearn%2Fstream');
		const worship = await thrown(() => run(locals('guest', ['guest', 'worship'])));
		expect(isHttpError(worship) && worship.status).toBe(403);
		expect(await run(locals('volunteer'))).toEqual({ setup: 'trad' });
		expect(await run(locals('volunteer'), '/my/learn/stream?s=contemp')).toEqual({
			setup: 'contemp'
		});
		expect(await run(locals('volunteer'), '/my/learn/stream?s=../x')).toEqual({ setup: 'trad' });
	});
});
