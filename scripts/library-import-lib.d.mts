export interface PlannedItem {
	key: string;
	id: string;
	title: string;
	body: string;
	bodyFrom: '' | 'file' | 'typed';
	gear: string[];
	supersededBy: string | null;
	visibility: 'team' | 'coordinators';
	file: {
		path: string;
		key: string;
		name: string;
		type: string;
		size: number;
		pages: number;
	} | null;
}

export interface ImportPlan {
	items: PlannedItem[];
	gearToAdd: { id: string; name: string }[];
	skipped: string[];
	problems: string[];
	warnings: string[];
}

export function importId(key: string): string;
export function safeRelative(path: unknown): string | null;
export function sqlText(s: string): string;
export function planImport(options: {
	manifest: unknown;
	readFile: (path: string) => Promise<Uint8Array | null>;
	readUpload: (
		bytes: Uint8Array,
		name: string
	) => Promise<
		| { ok: true; name: string; type: string; text: string; pages: number }
		| { ok: false; problem: string }
	>;
	gear?: { id: string; name: string }[];
	register?: unknown[];
	existing?: Set<string>;
}): Promise<ImportPlan>;
export function planSql(plan: ImportPlan, now?: string, by?: string): string[];
