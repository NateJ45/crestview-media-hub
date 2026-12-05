// Draws the iPhone startup pictures: what an installed hub shows while iOS opens it, before any
// page exists. Each is the launch screen's own still (src/app.html, DESIGN.md "Launch screen"):
// the dark field and the round mark at the same size and place, so nothing jumps when the page
// takes over.
//   node scripts/render-startup-images.mjs
// Uses sharp, which is not a dependency of this repo but arrives with wrangler; set SHARP_FROM to
// a package.json beside a node_modules that has it if that ever changes. Writes
// static/splash/<width>x<height>@<scale>.png and prints the <link> tags for src/app.html.
import { mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIELD = '#111318'; // the manifest's background_color and the launch screen's field
const NAVY = '#032868';
const SKY = '#1a95d3';
const DISC = 192; // .ln-stage in src/app.html, in CSS pixels

/** Portrait iPhones by CSS size and scale. iPads and landscape fall back to the plain field. */
export const SCREENS = [
	[320, 568, 2],
	[375, 667, 2],
	[414, 736, 3],
	[375, 812, 3],
	[414, 896, 2],
	[414, 896, 3],
	[390, 844, 3],
	[428, 926, 3],
	[393, 852, 3],
	[430, 932, 3],
	[402, 874, 3],
	[440, 956, 3]
];

let sharp;
try {
	sharp = createRequire(process.env.SHARP_FROM ?? import.meta.url)('sharp');
} catch {
	console.error('sharp is not installed here; see the note at the top of this file.');
	process.exit(1);
}

const logo = await readFile(join(root, 'src/lib/assets/crestview-logo-mark.svg'), 'utf8');
const paths = [...logo.matchAll(/<path[^>]*d="([^"]+)"[^>]*>/g)].map((m) => m[1]);
if (paths.length !== 32)
	throw new Error(`The logo's paths changed (${paths.length}): check the emblem.`);
const emblem = paths
	.slice(27)
	.map((d) => `<path d="${d}"/>`)
	.join('');

await mkdir(join(root, 'static/splash'), { recursive: true });
const tags = [];
for (const [w, h, scale] of SCREENS) {
	const size = DISC * scale;
	const disc = Buffer.from(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-20.75 -21.75 96.5 96.5">` +
			`<circle cx="27.5" cy="26.5" r="48.25" fill="${NAVY}"/><g fill="${SKY}">${emblem}</g></svg>`
	);
	const name = `${w}x${h}@${scale}.png`;
	await sharp({ create: { width: w * scale, height: h * scale, channels: 3, background: FIELD } })
		.composite([
			{
				input: disc,
				left: Math.round((w * scale - size) / 2),
				top: Math.round((h * scale - size) / 2)
			}
		])
		.png({ palette: true, compressionLevel: 9 })
		.toFile(join(root, 'static/splash', name));
	tags.push(
		`<link rel="apple-touch-startup-image" href="/splash/${name}" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${scale}) and (orientation: portrait)" />`
	);
}
console.log(tags.join('\n'));
