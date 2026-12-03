// The page title that tucks into the top rail as you scroll (DESIGN.md "Title tucks into the
// rail"). `PageHeader` and `SlimHeader` put `use:tuck={title}` on their title row; `TopRail`
// draws `railTitle.text` in its middle. The fade itself is CSS: the title row is the subject
// of a named view timeline (`--page-title`, scoped to the whole frame by `AppShell`), which
// fades the row out as it slides under the rail and fades the rail's copy in. Browsers without
// scroll-driven animations, and reduced motion, keep the title where it is and the rail's copy
// hidden (flat).

export const railTitle = $state({ text: '' });

/** The title row that owns the rail's copy, so a page leaving late never clears a new one. */
let owner: HTMLElement | null = null;

export function tuck(node: HTMLElement, text: string) {
	owner = node;
	railTitle.text = text;
	return {
		update(next: string) {
			if (owner === node) railTitle.text = next;
		},
		destroy() {
			if (owner !== node) return;
			owner = null;
			railTitle.text = '';
		}
	};
}
