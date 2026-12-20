// Draws the email pictures from the hub's drawings (docs/DESIGN.md "Sketches"): the light file on
// a pale rounded tile, as a PNG at three times its size in static/email/. Email apps cannot show
// SVG, and a navy line on a clear background would vanish in a dark inbox, so the tile is part of
// the picture. Run again after a drawing changes:
//   node scripts/email-art.mjs <path to a node_modules that has playwright>
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const from = process.argv[2] || process.cwd();
const need = createRequire(path.join(from, 'node_modules', 'x.js'));
let pw;
try {
	pw = need('playwright');
} catch {
	pw = need('playwright-core');
}
const list = readFileSync('src/lib/sketches.ts', 'utf8').match(/SKETCHES = \[([^\]]+)\]/)[1];
const names = [...list.matchAll(/'([\w-]+)'/g)].map((m) => m[1]);

const browser = await pw.chromium.launch();
const page = await browser.newPage({
	viewport: { width: 112, height: 112 },
	deviceScaleFactor: 3
});
for (const name of names) {
	const svg = readFileSync(`src/lib/assets/sketch/${name}-light.svg`).toString('base64');
	await page.setContent(
		`<body style="margin:0"><div style="width:112px;height:112px;border-radius:24px;background:#e6f3fb;display:grid;place-items:center"><img width="84" height="84" src="data:image/svg+xml;base64,${svg}"></div>`
	);
	writeFileSync(`static/email/art-${name}.png`, await page.screenshot({ omitBackground: true }));
}
await browser.close();
console.log(`${names.length} email pictures drawn`);
