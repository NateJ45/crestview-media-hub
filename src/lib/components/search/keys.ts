// Arrow keys through the result rows. Tab goes between groups (one row of each is in the Tab
// order, see Results.svelte); the arrows reach every row.
export function moveRow(e: KeyboardEvent, rows: HTMLElement[], back: () => void): void {
	if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
	const i = rows.indexOf(document.activeElement as HTMLElement);
	if (i < 0) return;
	e.preventDefault();
	if (e.key === 'ArrowDown') rows[Math.min(i + 1, rows.length - 1)]?.focus();
	else if (e.key === 'Home') rows[0]?.focus();
	else if (e.key === 'End') rows[rows.length - 1]?.focus();
	else if (i === 0) back();
	else rows[i - 1]?.focus();
}
