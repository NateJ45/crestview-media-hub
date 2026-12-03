// Draws the share cards (the picture a pasted link shows) for every place in the hub.
//   node --experimental-strip-types scripts/render-share-cards.mjs
// Needs Playwright with Chromium, like render-brand-assets.mjs (not a dependency of this repo):
// set PLAYWRIGHT_FROM to a package.json beside a node_modules that has it. Cards drawn from a
// media library picture (the Creative card) also need SHARE_MEDIA_FROM, the live hub's address.
// Reads the cards from src/lib/share-cards.ts, writes static/share/<key>.(png|jpg) and
// src/lib/share-cards.files.ts (served path plus a content hash, so a changed picture gets a
// new URL and chat apps fetch it again). No address is drawn into a card: the domain can move.
// DESIGN.md "Share cards".
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const NAVY = '#032868'; // --chrome in src/app.css
const SKY = '#1A95D3'; // the logo's blue
const W = 1200;
const H = 630;

let chromium;
try {
	const require = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url);
	({ chromium } = require('playwright'));
} catch {
	console.error('Playwright is not installed here; see the note at the top of this file.');
	process.exit(1);
}

// The card list is TypeScript; Node strips the types. Its one import (admin-nav) is only for
// path matching, so stub it out by loading a copy without that import.
const src = await readFile(join(root, 'src/lib/share-cards.ts'), 'utf8');
const tmp = join(root, 'scripts/.share-cards.tmp.mts');
await mkdir(dirname(tmp), { recursive: true });
await writeFile(
	tmp,
	src.replace(
		/^import .*admin-nav.*$/m,
		'const adminGroupOf = () => "today"; const inAdmin = () => false; type AdminGroupKey = string;'
	)
);
const { SHARE_CARDS } = await import(pathToFileURL(tmp).href);
await rm(tmp);

// Stroke icons, the same drawings as src/lib/components/Icon.svelte.
const ICONS = {
	home: '<path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" />',
	live: '<circle cx="12" cy="12" r="2" /><path d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8" />',
	book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" /><path d="M4 19V5M8 7h7" />',
	team: '<circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2.5" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M15 14.5c3 0 6 1.8 6 5.5" />',
	camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" />',
	lock: '<rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" />',
	calendar: '<rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" />',
	list: '<path d="M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2" />',
	user: '<circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8" />',
	layers: '<path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5" />',
	mic: '<path d="M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4M9 21h6" />',
	chart: '<path d="M4 20V11M10 20V4M16 20v-7M2 20h20" />',
	wrench:
		'<path d="M14.7 6.3a4 4 0 0 0-5 5L3 18l3 3 6.7-6.7a4 4 0 0 0 5-5l-2.5 2.5-2.5-.5-.5-2.5z" />',
	edit: '<path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" />',
	heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />'
};
const icon = (name, size, colour, weight = 1.6) =>
	`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${colour}" stroke-width="${weight}" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;

const logo = (await readFile(join(root, 'src/lib/assets/crestview-logo-ondark.svg'), 'utf8'))
	.replace(/ class="[^"]*"/, '')
	.replace(/ width="220" height="53"/, ' width="286" height="69"');

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Library pictures (a card's `media`) are fetched from the live hub, never kept in the repo:
// SHARE_MEDIA_FROM is the hub's address, e.g. https://media.<church-domain>.
const MEDIA_FROM = process.env.SHARE_MEDIA_FROM?.replace(/\/+$/, '');
const photoUri = async (c) => {
	if (c.media) {
		if (!MEDIA_FROM) throw new Error(`Card ${c.key} uses a library picture: set SHARE_MEDIA_FROM.`);
		const res = await fetch(`${MEDIA_FROM}/media/${c.media}/2400.jpg`);
		if (!res.ok) throw new Error(`${c.media}: ${res.status} from ${MEDIA_FROM}`);
		return `data:image/jpeg;base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`;
	}
	return `data:image/jpeg;base64,${(await readFile(join(root, `static/photos/${c.photo}-2400.jpg`))).toString('base64')}`;
};

const css = `
html,body{margin:0}
*{box-sizing:border-box}
body{width:${W}px;height:${H}px;background:${NAVY};position:relative;overflow:hidden;
  font-family:Figtree,sans-serif;color:#fff;-webkit-font-smoothing:antialiased}
.logo{position:absolute;left:72px;top:64px;display:block}
.text{position:absolute;left:72px;top:212px;right:72px;display:flex;flex-direction:column;gap:22px}
.pill{align-self:flex-start;display:flex;align-items:center;gap:12px;height:40px;padding:0 18px 0 14px;
  border-radius:999px;border:1.5px solid rgba(26,149,211,.55);background:rgba(26,149,211,.12);
  font:600 19px/1 Figtree,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#bfe3f7}
.dot{width:10px;height:10px;border-radius:50%;background:${SKY};box-shadow:0 0 0 4px rgba(26,149,211,.22)}
h1{margin:0;font:600 var(--t,104px)/1.02 Newsreader,Georgia,serif;letter-spacing:-.01em;text-wrap:balance}
p{margin:0;font:400 32px/1.3 Figtree,sans-serif;color:#cfe0f5;text-wrap:balance;max-width:780px}
.bar{position:absolute;left:0;right:0;bottom:0;height:10px;background:${SKY}}
.foot{position:absolute;left:72px;right:72px;bottom:44px;display:flex;align-items:center;gap:14px;
  padding-top:22px;border-top:1.5px solid rgba(255,255,255,.12);font:500 24px/1 Figtree,sans-serif;color:#9fb9dc}
.tile{position:absolute;right:72px;top:64px;width:184px;height:184px;border-radius:44px;display:grid;place-items:center;
  background:linear-gradient(160deg,rgba(26,149,211,.22),rgba(26,149,211,.08));border:1.5px solid rgba(26,149,211,.45)}
.photo{position:absolute;top:0;right:0;bottom:0;width:560px;background-size:cover;background-position:center}
.photo::before{content:'';position:absolute;inset:0;background:linear-gradient(90deg,${NAVY} 0,rgba(3,40,104,.6) 70px,rgba(3,40,104,0) 220px)}
.withphoto .text{right:auto;width:600px;top:188px}
.withphoto h1{--t:92px}
`;

const page = (body, cls = '') => `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600&family=Newsreader:opsz,wght@6..72,600&display=swap" rel="stylesheet">
<style>${css}</style></head><body class="${cls}">${body}</body></html>`;

async function htmlFor(c) {
	const pill = `<div class="pill"><span class="dot"></span>${esc(c.eyebrow)}</div>`;
	if (c.photo || c.media) {
		return page(
			`<div class="photo" style="background-image:url('${await photoUri(c)}')"></div>
<div class="logo">${logo}</div>
<div class="text">${pill}<h1>${esc(c.title)}</h1><p>${esc(c.line)}</p></div>
<div class="bar"></div>`,
			'withphoto'
		);
	}
	return page(`<div class="logo">${logo}</div>
<div class="tile">${icon(c.icon, 104, '#8fd0f2')}</div>
<div class="text">${pill}<h1>${esc(c.title)}</h1><p>${esc(c.line)}</p></div>
${
	c.signIn
		? `<div class="foot">${icon('lock', 26, '#9fb9dc', 2)}Team members sign in to open this</div>`
		: ''
}
<div class="bar"></div>`);
}

const outDir = join(root, 'static/share');
await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });

const browser = await chromium.launch({ args: ['--disable-gpu'] });
const files = {};
for (const c of Object.values(SHARE_CARDS)) {
	const p = await browser.newPage({ viewport: { width: W, height: H } });
	await p.setContent(await htmlFor(c), { waitUntil: 'networkidle' });
	await p.evaluate(() => document.fonts.ready);
	// Titles that wrap past two lines step down until they fit.
	await p.evaluate(() => {
		const h = document.querySelector('h1');
		let t = parseFloat(getComputedStyle(h).fontSize);
		while (h.getBoundingClientRect().height > t * 1.02 * 2 + 2 && t > 64) {
			t -= 4;
			h.style.setProperty('--t', `${t}px`);
		}
	});
	const jpg = Boolean(c.photo || c.media);
	const buf = await p.screenshot({
		type: jpg ? 'jpeg' : 'png',
		...(jpg ? { quality: 84 } : {}),
		clip: { x: 0, y: 0, width: W, height: H }
	});
	await p.close();
	const name = `${c.key}.${jpg ? 'jpg' : 'png'}`;
	await writeFile(join(outDir, name), buf);
	const v = createHash('sha1').update(buf).digest('hex').slice(0, 10);
	files[c.key] = `/share/${name}?v=${v}`;
	console.log(`static/share/${name}  ${Math.round(buf.length / 1024)} KB`);
}
await browser.close();

await writeFile(
	join(root, 'src/lib/share-cards.files.ts'),
	`// Written by scripts/render-share-cards.mjs: do not edit. Served path and content hash of
// each share card (a changed picture gets a new URL, so chat apps fetch it again).
export const SHARE_FILES: Record<string, string> = ${JSON.stringify(files, null, '\t')};
`
);
console.log('src/lib/share-cards.files.ts');
