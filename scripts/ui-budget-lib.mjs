// Counting rules for the UI budget (scripts/ui-budget.mjs). No dependencies, so CI can run it
// before anything else. Two numbers over the route files:
//   styleLines  lines inside page-local <style> blocks (the CSS pages write for themselves)
//   rawControls raw <input>, <select>, <textarea> and <table> tags (the kit has Field and
//               DataTable for these)
// Both may only go down. Lower them in scripts/ui-budget.json when a page adopts the kit.

/** Lines strictly between a <style ...> line and its </style> line, over a whole file. */
export function countStyleLines(source) {
	let lines = 0;
	let inStyle = false;
	for (const line of source.split(/\r?\n/)) {
		if (!inStyle) {
			const open = line.match(/<style(\s[^>]*)?>/);
			if (open) {
				inStyle = true;
				const rest = line.slice(open.index + open[0].length);
				if (rest.includes('</style>')) inStyle = false;
				else if (rest.trim()) lines += 1;
			}
		} else if (line.includes('</style>')) {
			inStyle = false;
			if (line.slice(0, line.indexOf('</style>')).trim()) lines += 1;
		} else {
			lines += 1;
		}
	}
	return lines;
}

/** Number of raw control tags in a file's markup (the <style> and <script> blocks are skipped). */
export function countRawControls(source) {
	const markup = source
		.replace(/<style[\s\S]*?<\/style>/g, '')
		.replace(/<script[\s\S]*?<\/script>/g, '');
	return (markup.match(/<(input|select|textarea|table)(?=[\s>/])/g) ?? []).length;
}

/** The two budget numbers for a list of { path, source } files. */
export function measure(files) {
	let styleLines = 0;
	let rawControls = 0;
	for (const f of files) {
		styleLines += countStyleLines(f.source);
		rawControls += countRawControls(f.source);
	}
	return { styleLines, rawControls };
}

/** Problems when `now` is worse than `baseline`; an empty list means the budget holds. */
export function compare(now, baseline) {
	const problems = [];
	for (const key of ['styleLines', 'rawControls']) {
		if (now[key] > baseline[key]) {
			problems.push(`${key} went up: ${baseline[key]} -> ${now[key]}`);
		}
	}
	return problems;
}
