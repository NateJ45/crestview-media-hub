// Code most visits never use: a leader's panels, an editor (docs/PERFORMANCE.md "Budgets"). It is
// fetched once the page is idle, so a first visit does not carry it and a first press does not wait
// for it. `LatePart` draws it, and says so with "Try again" when it does not come.
export class Late<T> {
	/** The code once it is here, its promise until then, null while nobody has asked for it. */
	code = $state.raw<T | Promise<T> | null>(null);
	#load: () => Promise<T>;
	#again = false;

	constructor(load: () => Promise<T>) {
		this.#load = load;
	}

	#ask() {
		const asked = this.#load();
		this.code = asked;
		asked.then((m) => (this.code = m)).catch(() => {});
	}

	/** Something that needs it is opening. */
	now() {
		if (!this.code) this.#ask();
	}

	/** Something that may need it is on the page: ask once the page has nothing else to do. */
	soon() {
		if (typeof requestIdleCallback === 'function')
			requestIdleCallback(() => this.now(), { timeout: 2000 });
		else setTimeout(() => this.now(), 300);
	}

	/** "Try again": once more, and after that the whole page, as a new version may have moved it. */
	again() {
		if (this.#again) return location.reload();
		this.#again = true;
		this.#ask();
	}
}
