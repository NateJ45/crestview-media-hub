// The checks behind scripts/desk-import.mjs, kept pure so they are tested (desk-import.spec.ts).
// A render set is one versioned unit: its pictures (<view>.webp) and its control map
// (controls.json) go in together under desk/<version>/, and desk/current.json moves last.

/** Reads the argument list. Dry run unless --local, or --remote with --yes-remote. */
export function parseDeskArgs(argv) {
	const out = {
		folder: null,
		version: null,
		images: null,
		controls: null,
		mode: 'dry',
		errors: []
	};
	let local = false;
	let remote = false;
	let yesRemote = false;
	for (let i = 0; i < argv.length; i++) {
		const a = argv[i];
		if (a === '--local') local = true;
		else if (a === '--remote') remote = true;
		else if (a === '--yes-remote') yesRemote = true;
		else if (a === '--version') out.version = argv[++i] ?? null;
		else if (a === '--images') out.images = argv[++i] ?? null;
		else if (a === '--controls') out.controls = argv[++i] ?? null;
		else if (a.startsWith('--')) out.errors.push(`Unknown option ${a}.`);
		else if (!out.folder) out.folder = a;
		else out.errors.push(`One folder only (got ${a} as well).`);
	}
	if (!out.folder) out.errors.push('Give the folder of renders.');
	if (!out.version || !/^v\d{1,3}$/.test(out.version))
		out.errors.push('Give --version v1 (or v2...): each render set is its own version.');
	if (local && remote) out.errors.push('Pick --local or --remote, not both.');
	if (remote && !yesRemote)
		out.errors.push(
			'--remote writes to the live library: it needs --yes-remote as well, and Nathan to say so first.'
		);
	if (yesRemote && !remote) out.errors.push('--yes-remote only goes with --remote.');
	out.mode = remote ? 'remote' : local ? 'local' : 'dry';
	return out;
}

/** A WebP file starts RIFF....WEBP. */
export const isWebp = (buf) =>
	buf.length > 12 &&
	String.fromCharCode(...buf.subarray(0, 4)) === 'RIFF' &&
	String.fromCharCode(...buf.subarray(8, 12)) === 'WEBP';

/**
 * Plans the import: which files become which views, and whether the control map covers every
 * id the trainer's words point at. `files` is [{ name, bytes }]: <view>.webp is the dark studio
 * picture, <view>-light.webp and <view>-booth.webp its twins (same camera, same boxes; a twin
 * without its base picture is left out), and views the trainer has no words for are left out.
 */
export function planDeskImport({ files, controls, knownViews, neededIds }) {
	const errors = [];
	const pictures = [];
	for (const f of files) {
		const m = /^([a-z0-9-]+?)(?:-(light|booth))?\.webp$/.exec(f.name);
		if (!m || !knownViews.includes(m[1])) continue;
		if (!isWebp(f.bytes)) {
			errors.push(`${f.name} is not a WebP picture.`);
			continue;
		}
		pictures.push({ view: m[1], variant: m[2] ?? 'dark', name: f.name });
	}
	const views = pictures.filter((p) => p.variant === 'dark');
	const has = (v) => views.some((p) => p.view === v);
	const twins = pictures.filter((p) => p.variant !== 'dark' && has(p.view));
	const variants = {
		light: twins.filter((p) => p.variant === 'light').map((p) => p.view),
		booth: twins.filter((p) => p.variant === 'booth').map((p) => p.view)
	};
	if (!views.length) errors.push(`No pictures named ${knownViews.join(', ')} (.webp) found.`);
	const list = controls && Array.isArray(controls.controls) ? controls.controls : null;
	if (!list) errors.push('controls.json has no "controls" list.');
	const ids = new Set((list ?? []).map((c) => c?.id));
	const missing = [...neededIds].filter((id) => !ids.has(id));
	if (list && missing.length)
		errors.push(
			`controls.json lacks ${missing.length} control(s) the trainer needs: ${missing.slice(0, 8).join(', ')}`
		);
	for (const { view } of views) {
		const seen = (list ?? []).some((c) => c?.views?.[view]);
		if (list && !seen) errors.push(`controls.json has no boxes for the ${view} view.`);
	}
	return { views, twins, variants, errors };
}
