// Single keys on or off, for this browser (WCAG 2.1.4: someone who speaks to their computer, or
// whose hand rests on the keys, can switch them off). On by default. Kept in localStorage, never in
// a cookie: a public page with any cookie but `theme` and `text` is not answered from the edge
// cache. Off stops every key that is only a letter, a number or a sign; Ctrl K, Esc, Tab and the
// arrows stay. docs/DESIGN.md "Keyboard shortcuts".
const KEY = 'single-keys';

function stored(): boolean {
	try {
		return localStorage.getItem(KEY) !== 'off';
	} catch {
		return true;
	}
}

class SingleKeys {
	#on = $state(typeof localStorage === 'undefined' ? true : stored());
	get on() {
		return this.#on;
	}
	set on(v: boolean) {
		this.#on = v;
		try {
			if (v) localStorage.removeItem(KEY);
			else localStorage.setItem(KEY, 'off');
		} catch {
			/* storage blocked: the choice lasts until the page is closed */
		}
	}
}
export const singleKeys = new SingleKeys();
