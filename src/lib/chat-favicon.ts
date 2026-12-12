// The tab's favicon wears a dot while there are unread messages that name the person, beside the
// tab title's count (chat-tab-title.ts). The dot is drawn over the page's own icon in the button
// colour with a ring, so it shows on a light or a dark tab bar; with nothing to say, the icon is
// put back exactly as it was. Browser only, nothing stored, and the count itself never leaves
// the tab (a number for the person, not for anyone else).

const SIZE = 64;

let link: HTMLLinkElement | null = null;
let original: string | null = null;
let made = false;
let token = 0;

const iconLink = (): HTMLLinkElement | null =>
	document.querySelector<HTMLLinkElement>('link[rel~="icon"]');

function loadImage(src: string): Promise<HTMLImageElement | null> {
	return new Promise((done) => {
		const img = new Image();
		img.onload = () => done(img);
		img.onerror = () => done(null);
		img.src = src;
	});
}

/** Show or take off the dot. Safe to call often; only the latest call wins. */
export async function setMentionMark(on: boolean): Promise<void> {
	if (typeof document === 'undefined') return;
	const mine = ++token;
	if (!on) {
		if (link && original !== null) {
			if (made) link.remove();
			else link.href = original;
		}
		link = null;
		original = null;
		made = false;
		return;
	}
	if (link) return; // already drawn
	const found = iconLink();
	const base = found?.href ?? '/favicon.ico';
	const img = await loadImage(base);
	if (mine !== token) return;
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = SIZE;
	const ctx = canvas.getContext('2d');
	if (!ctx) return;
	if (img) ctx.drawImage(img, 0, 0, SIZE, SIZE);
	const styles = getComputedStyle(document.documentElement);
	const fill = styles.getPropertyValue('--btn').trim() || 'currentColor';
	const ring = styles.getPropertyValue('--card').trim() || 'white';
	const r = SIZE * 0.26;
	const cx = SIZE - r - 2;
	const cy = r + 2;
	ctx.beginPath();
	ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
	ctx.fillStyle = ring;
	ctx.fill();
	ctx.beginPath();
	ctx.arc(cx, cy, r, 0, Math.PI * 2);
	ctx.fillStyle = fill;
	ctx.fill();
	let url: string;
	try {
		url = canvas.toDataURL('image/png');
	} catch {
		return; // a picture from another origin cannot be read back: leave the icon alone
	}
	if (mine !== token) return;
	if (found) {
		link = found;
		original = found.href;
		made = false;
	} else {
		link = document.createElement('link');
		link.rel = 'icon';
		document.head.appendChild(link);
		original = base;
		made = true;
	}
	link.href = url;
}
