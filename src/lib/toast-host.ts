// The toast stack has to be seen while a modal <dialog> (a Sheet) is open. A modal dialog is in
// the browser's top layer and makes the rest of the page inert, so a stack left in the root
// layout is drawn behind it and its Undo cannot be pressed. While one is open the stack moves
// inside it and is raised as a popover (top layer, placed against the window, not the sheet);
// when it closes the stack goes home. Browsers without popovers keep the old behaviour.

/** Where the stack sits above an open sheet's pinned footer, in px from the window's foot;
 * null leaves the stylesheet's own place. */
export function footClear(viewportHeight: number, footTop: number | null): number | null {
	if (footTop === null) return null;
	const px = Math.round(viewportHeight - footTop) + 8;
	return px > 8 && px < viewportHeight / 2 ? px : null;
}

export function toastHost(node: HTMLElement, count: number) {
	const home = node.parentElement;
	const can = typeof node.showPopover === 'function';
	let shown = count;

	function place(raise = false) {
		if (!can || !home) return;
		const modals = document.querySelectorAll<HTMLDialogElement>('dialog:modal');
		const dialog = shown > 0 ? modals[modals.length - 1] : undefined;
		const to = dialog ?? home;
		const moved = node.parentElement !== to || !node.isConnected;
		if (moved) to.appendChild(node);
		if (!dialog) {
			if (node.hasAttribute('popover')) node.removeAttribute('popover');
			node.style.removeProperty('bottom');
			return;
		}
		node.setAttribute('popover', 'manual');
		// A popover raised before the dialog sits under it: raise it again.
		if (raise || moved) if (node.matches(':popover-open')) node.hidePopover();
		if (!node.matches(':popover-open')) node.showPopover();
		const foot = dialog.querySelector('.foot');
		const px = footClear(window.innerHeight, foot?.getBoundingClientRect().top ?? null);
		if (px === null) node.style.removeProperty('bottom');
		else node.style.bottom = `${px}px`;
	}

	// A dialog opening or closing, or the sheet holding the stack leaving the page.
	const watch = new MutationObserver((changes) => {
		const dialogs = changes.some((c) => c.type === 'attributes');
		if (dialogs || !node.isConnected) place(dialogs);
	});
	watch.observe(document.body, { subtree: true, childList: true, attributeFilter: ['open'] });
	place();

	return {
		update(next: number) {
			shown = next;
			place();
		},
		destroy() {
			watch.disconnect();
		}
	};
}
