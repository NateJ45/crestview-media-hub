// Where in the hub a celebration may show (docs/DESIGN.md "The earned moment"). By itself, because
// the frame of every signed-in page asks it; the card and its rules (moment-spot.ts) load only when
// there is something to show.

/** 'page': the page shows it itself. 'over': the floating card may. null: not an Academy page. */
export function momentPlace(path: string): 'page' | 'over' | null {
	if (path === '/my/learn' || path === '/my/learn/progress') return 'page';
	return path.startsWith('/my/learn/') ? 'over' : null;
}
