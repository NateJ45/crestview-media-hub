export const META_LIMIT: number;
export const PSALTER_CHUNK: number;
export const SOURCE_FILES: string[];
export function buildDocs(src: Record<string, unknown>): {
	docs: { slug: string; title: string; meta: Record<string, unknown> }[];
	problems: string[];
};
export function sqlQ(s: string): string;
export function docSql(
	d: { slug: string; title: string; meta: Record<string, unknown> },
	now: string,
	force?: boolean
): string[];
