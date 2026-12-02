// "Dim room" (Photo): set shutter, aperture and ISO for a moment in a dim church, take the
// shot, and read what the drawn picture got: brightness, movement, grain and depth. Each
// setting is a whole stop, so the light sums are simple: a slower shutter, a wider aperture or a
// higher ISO each add one stop. Generic scenes, no real camera or room. Pure.
import { clampScore, passed } from './drills.js';

export const SHUTTERS = ['1/30', '1/60', '1/125', '1/250', '1/500'] as const;
export const APERTURES = ['f/2.8', 'f/4', 'f/5.6', 'f/8'] as const;
export const ISOS = ['400', '800', '1600', '3200', '6400'] as const;

/** Indexes into the three lists. */
export interface Settings {
	shutter: number;
	aperture: number;
	iso: number;
}

export interface DimScene {
	id: string;
	title: string;
	/** What is happening, in words. */
	what: string;
	/** What is drawn (the figures), for the picture. */
	subject: 'speaker' | 'singers' | 'band' | 'font' | 'candles';
	/** The room's light, in stops against the middle settings (1/125, f/2.8, ISO 400 = 0). */
	light: number;
	/** Slowest shutter index that freezes the movement here. */
	minShutter: number;
	/** Narrowest aperture index needed for depth (several rows sharp); 0 means any. */
	minAperture: number;
	/** A hint for Learn mode, in words. */
	hint: string;
}

export const DIM_SCENES: readonly DimScene[] = [
	{
		id: 'hands',
		title: 'Talking with their hands',
		what: 'The speaker at the lectern, moving their hands as they talk. Stage light only.',
		subject: 'speaker',
		light: -3,
		minShutter: 2,
		minAperture: 0,
		hint: 'Moving hands need 1/125 or faster. Open the aperture all the way, then raise the ISO until it is bright enough.'
	},
	{
		id: 'rows',
		title: 'Three rows of singers',
		what: 'A choir standing still in three rows. You want the back row sharp too.',
		subject: 'singers',
		light: -2,
		minShutter: 1,
		minAperture: 1,
		hint: 'Three rows need some depth: f/4 or narrower. They are still, so 1/60 is fine. Then set the ISO.'
	},
	{
		id: 'drummer',
		title: 'The drummer mid-song',
		what: 'The band under the brighter stage wash. The drummer is moving fast.',
		subject: 'band',
		light: -2,
		minShutter: 3,
		minAperture: 0,
		hint: 'Fast sticks need 1/250 or faster. Open the aperture wide, then add ISO.'
	},
	{
		id: 'candles',
		title: 'Candles in the dark',
		what: 'A very dark room lit by candles. Everyone is still, and you hold the camera steady.',
		subject: 'candles',
		light: -4,
		minShutter: 0,
		minAperture: 0,
		hint: 'Nothing is moving, so a slow shutter is fine: try 1/30 or 1/60 with the aperture wide open.'
	},
	{
		id: 'font',
		title: 'Water at the font',
		what: 'A baptism by the window. The minister is pouring water.',
		subject: 'font',
		light: -1,
		minShutter: 2,
		minAperture: 0,
		hint: 'Pouring water needs 1/125 or faster. There is window light, so you need less ISO than on the stage.'
	}
];

/** Where every round starts: a middle setting that is never already right for these scenes. */
export const START: Settings = { shutter: 1, aperture: 2, iso: 1 };

export const DIM_PER_ROUND = 3;

/**
 * Stops of exposure against "just right" (0). A slower shutter, a wider aperture (lower index)
 * and a higher ISO each add a stop.
 */
export const exposureOf = (scene: DimScene, s: Settings): number =>
	scene.light + (2 - s.shutter) + -s.aperture + s.iso;

export type CheckId = 'bright' | 'movement' | 'grain' | 'depth';

export interface DimCheck {
	id: CheckId;
	label: string;
	ok: boolean;
	words: string;
}

/** The picture you would get, as four checks in words. Grain is fine up to ISO 3200. */
export function judge(scene: DimScene, s: Settings): DimCheck[] {
	const ev = exposureOf(scene, s);
	const bright =
		ev === 0
			? 'just right'
			: ev < 0
				? ev === -1
					? 'a little dark'
					: 'too dark'
				: ev === 1
					? 'a little bright'
					: 'too bright';
	const out: DimCheck[] = [
		{ id: 'bright', label: 'Brightness', ok: ev === 0, words: bright },
		{
			id: 'movement',
			label: 'Movement',
			ok: s.shutter >= scene.minShutter,
			words: s.shutter >= scene.minShutter ? 'frozen' : 'blurred'
		},
		{
			id: 'grain',
			label: 'Grain',
			ok: s.iso <= 3,
			words: s.iso <= 2 ? 'clean' : s.iso === 3 ? 'a little, fine' : 'heavy'
		}
	];
	if (scene.minAperture > 0)
		out.push({
			id: 'depth',
			label: 'Back row',
			ok: s.aperture >= scene.minAperture,
			words: s.aperture >= scene.minAperture ? 'sharp' : 'soft'
		});
	return out;
}

export const allGood = (checks: readonly DimCheck[]): boolean => checks.every((c) => c.ok);

/** One settings that passes every check (for specs and Learn mode). Null if none exists. */
export function oneAnswer(scene: DimScene): Settings | null {
	for (let shutter = 0; shutter < SHUTTERS.length; shutter++)
		for (let aperture = 0; aperture < APERTURES.length; aperture++)
			for (let iso = 0; iso < ISOS.length; iso++) {
				const s = { shutter, aperture, iso };
				if (allGood(judge(scene, s))) return s;
			}
	return null;
}

/** Scenes for one round, in a repeatable order. */
export function dimRound(seed: number): DimScene[] {
	const n = DIM_SCENES.length;
	const start = Math.abs(Math.floor(seed)) % n;
	return Array.from({ length: DIM_PER_ROUND }, (_, i) => DIM_SCENES[(start + i * 2) % n]);
}

/** One entry per scene: how many shots it took. First shot 100, second 60, later 30. */
export function scoreShots(tries: readonly number[]) {
	const score = tries.length
		? clampScore(tries.reduce((n, t) => n + (t === 1 ? 100 : t === 2 ? 60 : 30), 0) / tries.length)
		: 0;
	return { score, clean: tries.length > 0 && tries.every((t) => t === 1), passed: passed(score) };
}
