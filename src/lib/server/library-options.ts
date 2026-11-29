// The lists the add and edit forms offer: gear, guides and the other documents.
import { listGear } from './gear.js';
import { listLibrary } from './library.js';
import { listPages } from './wiki.js';

export async function libraryFormOptions(db: D1Database, except = '') {
	const [gear, pages, docs] = await Promise.all([
		listGear(db),
		listPages(db),
		listLibrary(db, { priv: true })
	]);
	return {
		gear: gear.map((g) => ({ id: g.id, name: g.name, room: g.room })),
		guides: pages
			.map((p) => ({ slug: p.slug, title: p.title }))
			.sort((a, b) => a.title.localeCompare(b.title)),
		others: docs
			.filter((d) => d.id !== except)
			.map((d) => ({ id: d.id, title: d.title }))
			.sort((a, b) => a.title.localeCompare(b.title))
	};
}
