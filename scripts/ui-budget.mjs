// UI budget: page-local CSS and raw form controls in src/routes may only go down.
//   node scripts/ui-budget.mjs           check against scripts/ui-budget.json (CI)
//   node scripts/ui-budget.mjs --update  rewrite the baseline to today's (lower) numbers
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compare, measure } from './ui-budget-lib.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const baselinePath = join(root, 'scripts', 'ui-budget.json');

function walk(dir) {
	const out = [];
	for (const e of readdirSync(dir, { withFileTypes: true })) {
		const p = join(dir, e.name);
		if (e.isDirectory()) out.push(...walk(p));
		// src/routes/dev is the dev-only component gallery: not a page, a 404 outside `vite dev`.
		else if (e.name.endsWith('.svelte') && !/[\\/]routes[\\/]dev[\\/]/.test(p)) out.push(p);
	}
	return out;
}

const files = walk(join(root, 'src', 'routes')).map((path) => ({
	path,
	source: readFileSync(path, 'utf8')
}));
const now = measure(files);
const baseline = JSON.parse(readFileSync(baselinePath, 'utf8'));

if (process.argv.includes('--update')) {
	const problems = compare(now, baseline);
	if (problems.length) {
		console.error('Refusing to raise the baseline:\n  ' + problems.join('\n  '));
		process.exit(1);
	}
	writeFileSync(baselinePath, JSON.stringify(now, null, '\t') + '\n');
	console.log('Baseline updated:', now);
	process.exit(0);
}

console.log(
	`ui-budget: ${files.length} route files, styleLines ${now.styleLines} (budget ${baseline.styleLines}), rawControls ${now.rawControls} (budget ${baseline.rawControls})`
);
const problems = compare(now, baseline);
if (problems.length) {
	console.error(
		'UI budget exceeded:\n  ' +
			problems.join('\n  ') +
			'\nBuild the page from src/lib/components/ui (Field, DataTable, Card...) instead of page-local CSS and raw controls.'
	);
	process.exit(1);
}
if (now.styleLines < baseline.styleLines || now.rawControls < baseline.rawControls) {
	console.log(
		'Numbers went down: run `node scripts/ui-budget.mjs --update` and commit the baseline.'
	);
}
