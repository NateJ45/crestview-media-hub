// The bar's Preview button: bring the preview card into view and put focus on it, so a
// keyboard or screen reader person lands on it too. On phones the card sits under the form.
export const PREVIEW_ID = 'editor-preview';

export function focusPreview(id: string = PREVIEW_ID): void {
	const el = document.getElementById(id);
	if (!el) return;
	const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
	el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
	el.focus({ preventScroll: true });
}
