// The checks behind scripts/desk3d-import.mjs, kept pure so they are tested (desk3d.spec.ts).
// A 3D model joins a render set that is already imported: desk/<version>/3d/model.glb.gz (the
// glTF binary, gzipped here) and desk/<version>/3d/model.json (its sidecar). Nothing moves
// desk/current.json: the model shows up for whichever version the trainer is on.

/** Reads the argument list. Dry run unless --local, or --remote with --yes-remote. */
export function parseDesk3dArgs(argv) {
	const out = { folder: null, version: null, model: null, sidecar: null, mode: 'dry', errors: [] };
	let local = false;
	let remote = false;
	let yesRemote = false;
	for (let i = 0; i < argv.length; i++) {
		const a = argv[i];
		if (a === '--local') local = true;
		else if (a === '--remote') remote = true;
		else if (a === '--yes-remote') yesRemote = true;
		else if (a === '--version') out.version = argv[++i] ?? null;
		else if (a === '--model') out.model = argv[++i] ?? null;
		else if (a === '--sidecar') out.sidecar = argv[++i] ?? null;
		else if (a.startsWith('--')) out.errors.push(`Unknown option ${a}.`);
		else if (!out.folder) out.folder = a;
		else out.errors.push(`One folder only (got ${a} as well).`);
	}
	if (!out.folder) out.errors.push('Give the folder that holds the model and its sidecar.');
	if (!out.version || !/^v\d{1,3}$/.test(out.version))
		out.errors.push('Give --version v5 (the render set this model belongs to).');
	if (local && remote) out.errors.push('Pick --local or --remote, not both.');
	if (remote && !yesRemote)
		out.errors.push(
			'--remote writes to the live library: it needs --yes-remote as well, and Nathan to say so first.'
		);
	if (yesRemote && !remote) out.errors.push('--yes-remote only goes with --remote.');
	out.mode = remote ? 'remote' : local ? 'local' : 'dry';
	return out;
}

/** The node names in a glTF binary (GLB v2), or null when it is not one. */
export function glbNodeNames(buf) {
	if (buf.length < 28) return null;
	const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
	if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2) return null;
	const len = view.getUint32(12, true);
	if (view.getUint32(16, true) !== 0x4e4f534a || 20 + len > buf.length) return null;
	try {
		const json = JSON.parse(new TextDecoder().decode(buf.subarray(20, 20 + len)));
		return Array.isArray(json.nodes) ? json.nodes.map((n) => n?.name).filter(Boolean) : [];
	} catch {
		return null;
	}
}

/**
 * Checks a model and sidecar before anything is written: a real GLB, a sidecar the hub can read
 * (`parse` is parseDesk3d), every control the trainer's words point at named in both, and a
 * download small enough for church Wi-Fi.
 */
export function planDesk3dImport({ glb, gzipped, sidecar, parse, neededIds, maxGzBytes = 6e6 }) {
	const errors = [];
	const nodes = glbNodeNames(glb);
	if (!nodes) errors.push('The model is not a glTF binary (.glb, version 2).');
	const set = parse(sidecar);
	if (!set) errors.push('The sidecar does not have the shape the hub reads (parseDesk3d).');
	const names = new Set(nodes ?? []);
	const lackModel = [...neededIds].filter((id) => !names.has(id));
	if (nodes && lackModel.length)
		errors.push(
			`The model lacks ${lackModel.length} control node(s): ${lackModel.slice(0, 8).join(', ')}`
		);
	const lackSide = set ? [...neededIds].filter((id) => !set.controls[id]) : [];
	if (lackSide.length)
		errors.push(
			`The sidecar lacks ${lackSide.length} control(s): ${lackSide.slice(0, 8).join(', ')}`
		);
	if (gzipped > maxGzBytes)
		errors.push(
			`The model is ${(gzipped / 1e6).toFixed(1)} MB gzipped; keep it under ${maxGzBytes / 1e6} MB.`
		);
	return {
		errors,
		nodes: nodes?.length ?? 0,
		controls: set ? Object.keys(set.controls).length : 0,
		cameras: set ? Object.keys(set.cameras) : []
	};
}
