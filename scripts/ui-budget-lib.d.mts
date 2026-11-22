export function countStyleLines(source: string): number;
export function countRawControls(source: string): number;
export function measure(files: { path: string; source: string }[]): {
	styleLines: number;
	rawControls: number;
};
export function compare(
	now: { styleLines: number; rawControls: number },
	baseline: { styleLines: number; rawControls: number }
): string[];
