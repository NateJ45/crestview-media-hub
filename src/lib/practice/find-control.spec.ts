// "Find the control" (the desk trainer's Check yourself): the prompts, the round, the answers,
// the crop frames and their hit areas, and the capability on the way in.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { parseControlMap, pickAt } from '#lib/desk.js';
import { DESK_CONTROLS, controlByKey, deskTrainerChecked } from '#lib/content/desk-controls.js';
import { PASS_SCORE, drillById } from './drills';
import {
	FIND_FRAMES,
	FIND_PROMPTS,
	FRAME_ASPECT,
	PROMPTS_PER_ROUND,
	answerNames,
	buildRound,
	cropFor,
	frameFor,
	frameSpots,
	isRight,
	missLine,
	promptById,
	scoreFinds,
	unasked
} from './find-control';

// A placeholder control map: the trainer's ids from the model, boxes rounded (no renders).
const map = parseControlMap(JSON.parse(readFileSync('fixtures/desk-controls.json', 'utf8')))!;
const taught = new Set(DESK_CONTROLS.map((d) => d.key));
const BLAME = /\b(wrong|fail|failed|mistake|incorrect|lost|lose)\b/i;

describe('the prompts', () => {
	it('has 25 to 30, with ids of their own', () => {
		expect(FIND_PROMPTS.length).toBeGreaterThanOrEqual(25);
		expect(FIND_PROMPTS.length).toBeLessThanOrEqual(30);
		expect(new Set(FIND_PROMPTS.map((q) => q.id)).size).toBe(FIND_PROMPTS.length);
		expect(new Set(FIND_PROMPTS.map((q) => q.situation)).size).toBe(FIND_PROMPTS.length);
	});
	it('answers only with taught controls whose ids are in the control map', () => {
		for (const q of FIND_PROMPTS) {
			expect(q.answers.length, q.id).toBeGreaterThanOrEqual(1);
			expect(new Set(q.answers).size, q.id).toBe(q.answers.length);
			for (const a of q.answers) {
				expect(taught.has(a), `${q.id}: ${a}`).toBe(true);
				for (const id of controlByKey(a)!.ids) expect(map[id], `${q.id}: ${id}`).toBeDefined();
			}
		}
	});
	it('asks the important controls more than once, so a place is not the answer', () => {
		const count = (k: string) => FIND_PROMPTS.filter((q) => q.answers.includes(k)).length;
		for (const k of ['gain', 'fader', 'mute', 'solo', 'layers'])
			expect(count(k), k).toBeGreaterThanOrEqual(2);
		// The few nobody is asked for are ones the words say to leave alone or that pair with another.
		expect(unasked().sort()).toEqual(['eq-freq', 'eq-width', 'outputs', 'screen', 'screen-knobs']);
	});
	it('keeps the situation and the why to one sentence each', () => {
		for (const q of FIND_PROMPTS) {
			for (const [s, max] of [
				[q.situation, 140],
				[q.why, 150]
			] as const) {
				expect(s.length, `${q.id}: ${s}`).toBeLessThanOrEqual(max);
				expect(s, q.id).toMatch(/^[A-Z0-9].*\.$/);
				expect(s.slice(0, -1), q.id).not.toMatch(/[.!?] [A-Z]/);
			}
		}
	});
	it('says nothing a public repo must not hold, no long dashes and no blame', () => {
		const text = JSON.stringify([FIND_PROMPTS, FIND_FRAMES]);
		expect(text).not.toMatch(/\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/); // an IP address
		expect(text).not.toMatch(/@|https?:|serial|password|passcode|login|wi-?fi name|ssid/i);
		expect(text).not.toMatch(/behringer|midas|x32|churchfront/i); // no maker or brand text
		expect(text).not.toMatch(/—|–/);
		expect(text).not.toMatch(BLAME);
	});
	it('never ties a socket number to a channel: any input can reach any channel', () => {
		const text = JSON.stringify(FIND_PROMPTS);
		expect(text).not.toMatch(/same number|blocks? of (8|eight)|input \d+ (is|goes to) channel/i);
	});
	it('stays under the "Being checked" mark of the trainer', () => {
		expect(deskTrainerChecked).toBe(false);
	});
});

describe('a round', () => {
	it('is six prompts with no control a right answer twice', () => {
		for (let seed = 0; seed < 300; seed++) {
			const round = buildRound(seed);
			expect(round.length, `seed ${seed}`).toBe(PROMPTS_PER_ROUND);
			const keys = round.flatMap((q) => q.answers);
			expect(new Set(keys).size, `seed ${seed}`).toBe(keys.length);
		}
	});
	it('is the same for the same seed and changes with it', () => {
		const ids = (seed: number) => buildRound(seed).map((q) => q.id);
		expect(ids(7)).toEqual(ids(7));
		expect(new Set([1, 2, 3, 4, 5, 6].map((s) => ids(s).join())).size).toBeGreaterThan(3);
	});
	it('reaches every prompt across rounds', () => {
		const seen = new Set<string>();
		for (let seed = 0; seed < 200; seed++) for (const q of buildRound(seed)) seen.add(q.id);
		expect(seen.size).toBe(FIND_PROMPTS.length);
	});
	it('gives what it can from a short list', () => {
		expect(buildRound(1, FIND_PROMPTS.slice(0, 2)).length).toBe(1); // both ask for gain
		expect(buildRound(1, [])).toEqual([]);
	});
});

describe('answers', () => {
	const after = promptById('mute-after')!;
	it('accepts each honest answer and nothing else', () => {
		expect(after.answers).toEqual(['mute', 'fader']);
		expect(isRight(after, 'mute')).toBe(true);
		expect(isRight(after, 'fader')).toBe(true);
		expect(isRight(after, 'gain')).toBe(false);
		expect(isRight(after, null)).toBe(false);
		expect(isRight(after, 'not-a-control')).toBe(false);
		expect(answerNames(after)).toBe('Mute or Channel fader');
		expect(answerNames(promptById('gain-weak')!)).toBe('Gain');
	});
	it('says calmly what the picked control does and points back to the right one', () => {
		const line = missLine(promptById('gain-weak')!, 'mute');
		expect(line).toBe(
			'That was Mute: switches the channel off while it is lit, and back on when you press it again. For this job, look at Gain.'
		);
		for (const q of FIND_PROMPTS)
			for (const d of DESK_CONTROLS) {
				if (isRight(q, d.key)) continue;
				const l = missLine(q, d.key);
				expect(l).toContain(d.name);
				expect(l).toContain(answerNames(q));
				expect(l).not.toMatch(BLAME);
			}
	});
	it('counts what was found first time, with no loss for the rest', () => {
		expect(scoreFinds([true, true, true, true, true, true])).toEqual({
			first: 6,
			of: 6,
			score: 100,
			clean: true,
			passed: true
		});
		expect(scoreFinds([true, true, true, true, true, false])).toMatchObject({
			first: 5,
			score: 83,
			clean: false,
			passed: true
		});
		expect(scoreFinds([true, false, false, false, false, false]).score).toBe(17);
		expect(scoreFinds([false, false]).score).toBe(0);
		expect(scoreFinds([])).toMatchObject({ first: 0, of: 0, score: 0, clean: false });
		expect(PASS_SCORE).toBe(70);
	});
});

describe('the frames', () => {
	it('put every taught control on exactly one frame, in its own best view', () => {
		const keys = FIND_FRAMES.flatMap((f) => f.keys);
		expect([...keys].sort()).toEqual([...taught].sort());
		for (const f of FIND_FRAMES) {
			for (const k of f.keys) expect(controlByKey(k)!.view, k).toBe(f.view);
			expect(f.alt.length, f.id).toBeGreaterThan(40);
		}
		for (const q of FIND_PROMPTS) expect(frameFor(q).keys).toContain(q.answers[0]);
	});
	it('crop inside the picture, between tall and the shape of the picture', () => {
		for (const f of FIND_FRAMES) {
			const c = cropFor(f, map)!;
			expect(c, f.id).not.toBeNull();
			expect(c.x).toBeGreaterThanOrEqual(0);
			expect(c.y).toBeGreaterThanOrEqual(0);
			expect(c.x + c.w).toBeLessThanOrEqual(1 + 1e-9);
			expect(c.y + c.h).toBeLessThanOrEqual(1 + 1e-9);
			expect(c.aspect).toBeGreaterThanOrEqual(FRAME_ASPECT.min);
			expect(c.aspect).toBeLessThanOrEqual(FRAME_ASPECT.max);
			// Every control of the frame is wholly inside it.
			const spots = frameSpots(f, map, c);
			expect(spots.length, f.id).toBe(f.keys.length);
			for (const s of spots) {
				expect(s.box.x, s.key).toBeGreaterThanOrEqual(0);
				expect(s.box.y, s.key).toBeGreaterThanOrEqual(0);
				expect(s.box.x + s.box.w, s.key).toBeLessThanOrEqual(1);
				expect(s.box.y + s.box.h, s.key).toBeLessThanOrEqual(1);
			}
		}
		expect(cropFor(FIND_FRAMES[0], {})).toBeNull();
	});
	it('gives every control a 44px hit area of its own on a phone (a 358px wide picture)', () => {
		const W = 358;
		for (const f of FIND_FRAMES) {
			const c = cropFor(f, map)!;
			// The picture is never taller than 36rem; a tall frame is drawn narrower to fit.
			const w = Math.min(W, 576 * c.aspect);
			const h = w / c.aspect;
			const spots = frameSpots(f, map, c);
			const crowded: string[] = [];
			for (const s of spots) {
				const cx = s.box.x + s.box.w / 2;
				const cy = s.box.y + s.box.h / 2;
				// Its centre is its own, and so is a point 21px from it in each direction.
				for (const [dx, dy] of [
					[0, 0],
					[21, 0],
					[-21, 0],
					[0, 21],
					[0, -21]
				])
					if (pickAt(cx + dx / w, cy + dy / h, spots, 44 / w, 44 / h) !== s.key)
						crowded.push(`${s.key} ${dx},${dy}`);
			}
			expect(crowded, `${f.id} at ${Math.round(w)}px, ${(w / (c.w * 1600)).toFixed(2)}x`).toEqual(
				[]
			);
		}
	});
});

describe('the way in', () => {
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

	it('is a drill in the registry that plays on the sound desk trainer', () => {
		expect(drillById('find-the-control')).toMatchObject({
			href: '/my/learn/desk?mode=check',
			paths: ['sound']
		});
	});
	it('checks the capability before the Practice address sends anyone to the trainer', async () => {
		const { load } = await import('../../routes/(team)/my/learn/practice/[drill]/+page.server');
		const run = (who: App.Locals) =>
			thrown(() =>
				load({
					locals: who,
					url: url('/my/learn/practice/find-the-control'),
					params: { drill: 'find-the-control' },
					depends: () => {}
				} as never)
			);
		const out = await run(locals(null));
		expect(isRedirect(out) && out.location).toBe(
			'/sign-in?next=%2Fmy%2Flearn%2Fpractice%2Ffind-the-control'
		);
		const worship = await run(locals('guest', ['guest', 'worship']));
		expect(isHttpError(worship) && worship.status).toBe(403);
		const team = await run(locals('volunteer'));
		expect(isRedirect(team) && team.status).toBe(307);
		expect(isRedirect(team) && team.location).toBe('/my/learn/desk?mode=check');
	});
	it('saves a round only for a signed-in team member', async () => {
		const { POST } = await import('../../routes/(team)/my/learn/practice/result/+server');
		const post = (who: App.Locals) =>
			thrown(() =>
				POST({
					locals: who,
					url: url('/my/learn/practice/result'),
					request: new Request('https://hub.example.org/my/learn/practice/result', {
						method: 'POST',
						headers: { 'content-type': 'application/json' },
						body: JSON.stringify({ drill: 'find-the-control', score: 83, person: 'Jordan' })
					})
				} as never)
			);
		const out = await post(locals(null));
		expect(isRedirect(out) || (isHttpError(out) && out.status === 401)).toBe(true);
		const worship = await post(locals('guest', ['guest', 'worship']));
		expect(isHttpError(worship) && worship.status).toBe(403);
	});
});
