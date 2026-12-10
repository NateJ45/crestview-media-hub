// Renders the email copy of the meeting-minutes banner: static/news/minutes-banner.svg (the one
// drawing, also shown on the site) to static/email/news-minutes.png at 1800x788 (3x the 600px an
// email shows it at), cropped to the same 16:7 band the post page uses. Mail apps cannot show SVG.
// Run: node scripts/render-minutes-banner.mjs   (docs/DESIGN.md "Minutes banner")
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';

const svg = await readFile(new URL('../static/news/minutes-banner.svg', import.meta.url));
const out = new URL('../static/email/news-minutes.png', import.meta.url);
await sharp(svg, { density: 288 })
	.resize(1800, 788, { fit: 'cover', position: 'right' })
	.png({ compressionLevel: 9, palette: false })
	.toFile(out.pathname.replace(/^\/([A-Za-z]:)/, '$1'));
console.log('wrote static/email/news-minutes.png');
