export interface Desk3dArgs {
	folder: string | null;
	version: string | null;
	model: string | null;
	sidecar: string | null;
	mode: 'dry' | 'local' | 'remote';
	errors: string[];
}
export function parseDesk3dArgs(argv: string[]): Desk3dArgs;
export function glbNodeNames(buf: Uint8Array): string[] | null;
export function planDesk3dImport(input: {
	glb: Uint8Array;
	gzipped: number;
	sidecar: unknown;
	parse: (
		raw: unknown
	) => { controls: Record<string, unknown>; cameras: Record<string, unknown> } | null;
	neededIds: Iterable<string>;
	maxGzBytes?: number;
}): { errors: string[]; nodes: number; controls: number; cameras: string[] };
