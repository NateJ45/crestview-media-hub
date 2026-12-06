// A refused save on a long form puts its message beside the field, which can be well above the
// button that was pressed, so the press seems to do nothing. Moving focus to the first field with
// a problem scrolls it into view and has a screen reader say why (DESIGN.md "Feedback").
import { tick } from 'svelte';

/** Focus the first field marked `aria-invalid` once the problems have been drawn. */
export async function showFirstProblem(form: Element): Promise<void> {
	await tick();
	form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
}
