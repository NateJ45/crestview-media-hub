// Brings the hub's drawings in from the craft studio (docs/DESIGN.md "Sketches").
//   node scripts/sketches.mjs "<folder with camera.svg, camera-small.svg ...>"
// The studio draws one file a size with CSS variables for its colours. The hub shows drawings as
// <img>, which cannot see the page's variables, so each becomes a light and a dark file here.
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const DARK = {
	line: '#fdf4ed',
	blue: '#4fb4e6',
	mark: '#fdf4ed',
	paper: '#0d2d66',
	'paper-shade': '#08204b',
	'paper-lit': '#1a4488',
	wash: '#17639a',
	'wash-shade': '#0f4675',
	'wash-lit': '#2b80bb'
};
/** The studio's file names where the hub's differ (src/lib/sketches.ts). */
const RENAME = { checklist: 'clipboard', empty: 'tray' };

const from = process.argv[2];
if (!from) throw new Error('Say which folder the drawings are in.');
const to = 'src/lib/assets/sketch';
const VAR = /var\(--art-([a-z-]+),\s*(#[0-9a-f]{3,8})\)/gi;

for (const f of readdirSync(to)) rmSync(join(to, f));
for (const f of readdirSync(from).filter((f) => f.endsWith('.svg'))) {
	const [, base, small = ''] = /^(.+?)(-small)?\.svg$/.exec(f);
	const name = RENAME[base] ?? base;
	const svg = readFileSync(join(from, f), 'utf8').replaceAll('\r\n', '\n');
	const write = (theme, colour) => {
		const out = svg.replace(VAR, colour);
		if (out.includes('var(')) throw new Error(`${f}: a colour is still a variable`);
		writeFileSync(join(to, `${name}-${theme}${small}.svg`), out);
	};
	write('light', (_, key, light) => light);
	write('dark', (_, key) => {
		if (!DARK[key]) throw new Error(`${f}: no dark colour for --art-${key}`);
		return DARK[key];
	});
}
