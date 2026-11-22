// A one-line field that wraps instead of cutting long text off: put it on a <textarea rows="1">.
// It grows to fit every line at any width, Enter does not add a line break (it would be lost
// on save), and pasted line breaks become spaces. `field-sizing: content` does this in newer
// browsers; the height sum below covers the rest.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function autogrow(el: HTMLTextAreaElement, _value?: string) {
	const fit = () => {
		el.style.height = 'auto';
		el.style.height = `${el.scrollHeight}px`;
	};
	const onInput = () => {
		if (/[\r\n]/.test(el.value)) {
			const at = el.selectionStart;
			el.value = el.value.replace(/\s*[\r\n]+\s*/g, ' ');
			el.setSelectionRange(at, at);
			el.dispatchEvent(new Event('input', { bubbles: true }));
			return;
		}
		fit();
	};
	const onKey = (e: KeyboardEvent) => {
		if (e.key === 'Enter' && !e.isComposing) e.preventDefault();
	};
	// Refit when the width changes (window, drawer, preview), not on our own height changes.
	let width = 0;
	const ro = new ResizeObserver(([entry]) => {
		const w = entry.contentRect.width;
		if (w !== width) {
			width = w;
			fit();
		}
	});
	ro.observe(el);
	el.addEventListener('input', onInput);
	el.addEventListener('keydown', onKey);
	queueMicrotask(fit);
	return {
		/** Call with the bound value so a value set from code (restore, reset) refits too. */
		update: () => queueMicrotask(fit),
		destroy() {
			ro.disconnect();
			el.removeEventListener('input', onInput);
			el.removeEventListener('keydown', onKey);
		}
	};
}
