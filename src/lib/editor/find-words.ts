// "Edit these words" on the live page opens the page editor on the section they are in; this finds the
// field that holds them, brings it into view and selects them, so the next key typed changes them.

/** Words compared the way a person reads them: one space, plain quotes, any case. */
export const asRead = (s: string): string =>
	s
		.replace(/[\u2018\u2019]/g, "'")
		.replace(/[\u201c\u201d]/g, '"')
		.replace(/\s+/g, ' ')
		.trim()
		.toLowerCase();

type Typed = HTMLInputElement | HTMLTextAreaElement;
const typed = (el: HTMLElement): el is Typed => 'value' in el && 'setSelectionRange' in el;

/** Focus the first field under `root` holding `words`. False when none does (yet). */
export function focusWords(root: ParentNode, words: string): boolean {
	const want = asRead(words);
	if (!want) return false;
	const fields = root.querySelectorAll<HTMLElement>(
		'input:not([type]), input[type="text"], textarea, [contenteditable="true"]'
	);
	for (const el of fields) {
		const value = typed(el) ? el.value : (el.textContent ?? '');
		if (!asRead(value).includes(want)) continue;
		el.scrollIntoView({ block: 'center' });
		el.focus({ preventScroll: true });
		if (typed(el)) {
			const at = value.toLowerCase().indexOf(words.toLowerCase());
			if (at >= 0) el.setSelectionRange(at, at + words.length);
		}
		return true;
	}
	return false;
}

/**
 * `focusWords` on the page just opened. The box for formatted words is fetched after the rest, and
 * that takes seconds on a slow phone, so it keeps looking for ten. The first press or key ends it:
 * somebody already at work never has the cursor taken away.
 */
export function focusWordsSoon(words: string | null): () => void {
	if (!words || focusWords(document, words)) return () => {};
	let tries = 0;
	const stop = () => {
		clearInterval(t);
		removeEventListener('pointerdown', stop, true);
		removeEventListener('keydown', stop, true);
	};
	const t = setInterval(() => {
		if (focusWords(document, words) || ++tries > 66) stop();
	}, 150);
	addEventListener('pointerdown', stop, true);
	addEventListener('keydown', stop, true);
	return stop;
}
