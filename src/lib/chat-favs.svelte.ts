// Favourite GIFs in the browser (build A1): one list shared by the picker's GIFs and Shelf tabs, so
// a star shows at once everywhere. It starts from the layout's `gifFavs` (D1, per person) and every
// change is saved through /my/chat/me; a refused save puts the star back. Never localStorage.
import { setFav } from './chat-me.js';

class Favs {
	list = $state<string[]>([]);
	private seeded = false;

	/** Take the server's list once per page load (later loads keep the browser's copy). */
	seed(from: readonly string[] | undefined) {
		if (this.seeded || !from) return;
		this.seeded = true;
		this.list = [...from];
	}

	has(ref: string): boolean {
		return this.list.includes(ref);
	}

	async toggle(ref: string): Promise<void> {
		const on = !this.has(ref);
		this.list = on ? [ref, ...this.list] : this.list.filter((f) => f !== ref);
		if (!(await setFav(ref, on)))
			this.list = on ? this.list.filter((f) => f !== ref) : [ref, ...this.list];
	}
}

export const favs = new Favs();
