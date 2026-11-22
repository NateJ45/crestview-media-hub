export const ASSET_MAX: number;
export const IMPORT_NAME: string;
export const IMPORT_NOTE: string;
export const CHUNK_BYTES: number;
export const SLUG_SHAPE: RegExp;
export function mimeFor(name: string): string | null;
export function sqlString(s: unknown): string;
export function sqlNumber(n: number): string;
export function assetIdFor(bytes: Uint8Array): string;
export function parseFrontmatter(text: string): {
	meta: Record<string, string | string[]>;
	body: string;
};
export function asList(v: unknown): string[];
export function slugFor(relPath: string): string;
export function parentSlugFor(slug: string, allSlugs: Iterable<string>): string | null;
export function referencedAssets(body: string): Set<string>;
export function rewriteImages(body: string, ids: Map<string, string>): string;
export function assetSql(
	asset: { id: string; name: string; mime: string; bytes: Uint8Array },
	now: string
): string[];
export interface SeedPage {
	slug: string;
	parentSlug: string | null;
	position: number;
	title: string;
	summary: string;
	area: string;
	jobs: string[];
	symptoms: string[];
	ask: string;
	body: string;
}
export function pageSql(page: SeedPage, now: string, force?: boolean): string[];
