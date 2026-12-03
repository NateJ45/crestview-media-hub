// Module 7, What we did together: a band of the team's month, counts only. Never who, never a
// ranking, never a comparison with another month or team. A count of zero is not drawn (no
// tile says "0 posts"); with fewer than two tiles left the card is not drawn. Which counts follow the
// person's team (AV: Sundays and lessons; Creative: posts, shoots and lessons; a coordinator
// sees them all). Pure.
import { pluralWord } from '#lib/format.js';
import type { HomeData, ModuleDef, Persona } from './types.js';

type Tile = { label: string; value: number; word: string };

const TILES = {
	sundays: (d: HomeData): Tile => ({
		label: 'Sundays',
		value: d.together.sundays,
		word: `${pluralWord(d.together.sundays, 'Sunday')} covered`
	}),
	posts: (d: HomeData): Tile => ({
		label: 'Posts',
		value: d.together.posts,
		word: `${pluralWord(d.together.posts, 'post')} went out`
	}),
	shoots: (d: HomeData): Tile => ({
		label: 'Shoots',
		value: d.together.shoots,
		word: `${pluralWord(d.together.shoots, 'shoot')} done`
	}),
	lessons: (d: HomeData): Tile => ({
		label: 'Lessons',
		value: d.together.lessons,
		word: `${pluralWord(d.together.lessons, 'lesson')} finished`
	})
} as const;

const WHICH: Record<Persona, readonly (keyof typeof TILES)[]> = {
	av: ['sundays', 'lessons'],
	creative: ['posts', 'shoots', 'lessons'],
	social: ['posts', 'shoots', 'lessons'],
	avCreative: ['sundays', 'posts', 'shoots', 'lessons'],
	coordinator: ['sundays', 'posts', 'shoots', 'lessons'],
	youth: [],
	other: ['sundays', 'lessons']
};

export const together: ModuleDef = {
	id: 'together',
	build({ data }, persona) {
		if (data.live) return null;
		const tiles = WHICH[persona].map((k) => TILES[k](data)).filter((t) => t.value > 0);
		// One lone count reads thin: the band needs two or more.
		return tiles.length >= 2 ? { kind: 'together', tiles } : null;
	}
};
