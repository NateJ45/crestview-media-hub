export interface DeskArgs {
	folder: string | null;
	version: string | null;
	images: string | null;
	controls: string | null;
	mode: 'dry' | 'local' | 'remote';
	errors: string[];
}
export function parseDeskArgs(argv: string[]): DeskArgs;
export function isWebp(buf: Uint8Array): boolean;
export function planDeskImport(input: {
	files: { name: string; bytes: Uint8Array }[];
	controls: unknown;
	knownViews: readonly string[];
	neededIds: Iterable<string>;
}): { views: { view: string; name: string }[]; errors: string[] };
