// Module 6, Your team this week: what the team did and is about to do. Last Sunday's recap
// (the reader's own part is a link; the team side is a count), people new to the team by first
// name, posts that went out (a title and a cleared picture, never who made it), pictures
// cleared for public use and shoots coming up. The blocks come in the order that fits the
// person's teams (Creative leaders with shoots and pictures). A block with nothing to say is
// left out; no blocks, no card. The loader already applied the privacy rules; this never
// sees a maker, a contact or an away date. Pure.
import type { HomeData, HomeInput, ModuleDef, Persona, TeamWeekBlock } from './types.js';

const MAX_NAMES = 4;

function block(d: HomeData, type: TeamWeekBlock['type']): TeamWeekBlock | null {
	switch (type) {
		case 'recap':
			return d.recap
				? { type, date: d.recap.date, served: d.recap.served, own: d.recap.own, team: 'all' }
				: null;
		case 'welcomed':
			return d.welcomed.length
				? { type, names: [...new Set(d.welcomed.map((w) => w.name))].slice(0, MAX_NAMES) }
				: null;
		case 'posts':
			return d.posts.length ? { type, posts: d.posts.slice(0, 3) } : null;
		case 'photos':
			return d.photos.length ? { type, photos: d.photos.slice(0, 3) } : null;
		case 'shoots':
			return d.shoots.length
				? {
						type,
						shoots: d.shoots
							.slice(0, 3)
							.map(({ id, title, date, spots }) => ({ id, title, date, spots }))
					}
				: null;
	}
}

/** Which blocks, in which order, for a persona. */
export const BLOCK_ORDER: Record<Persona, readonly TeamWeekBlock['type'][]> = {
	av: ['recap', 'welcomed'],
	creative: ['shoots', 'photos', 'posts', 'recap', 'welcomed'],
	social: ['posts', 'shoots', 'photos', 'welcomed'],
	avCreative: ['recap', 'welcomed', 'shoots', 'photos', 'posts'],
	coordinator: ['recap', 'welcomed', 'posts', 'shoots', 'photos'],
	youth: [],
	other: ['welcomed']
};

export function teamWeekBlocks(i: HomeInput, persona: Persona): TeamWeekBlock[] {
	return BLOCK_ORDER[persona].flatMap((t) => {
		const b = block(i.data, t);
		return b ? [b] : [];
	});
}

export const teamWeek: ModuleDef = {
	id: 'team-week',
	build(i, persona) {
		if (i.data.live) return null;
		const blocks = teamWeekBlocks(i, persona);
		return blocks.length ? { kind: 'team-week', blocks } : null;
	}
};
