// How many Sunday columns the Board draws for a measured width. Columns are at least 300px
// with a 16px gap and share the whole row; below 720px it is one Sunday at a time. A width of
// 0 or less means "not measured yet" (the server render): four columns.
export const BOARD_MIN = 300;
export const BOARD_GAP = 16;
export const BOARD_DEFAULT = 4;

export function boardColumns(width: number): number {
	if (!Number.isFinite(width) || width <= 0) return BOARD_DEFAULT;
	if (width < 720) return 1;
	return Math.max(1, Math.floor((width + BOARD_GAP) / (BOARD_MIN + BOARD_GAP)));
}
