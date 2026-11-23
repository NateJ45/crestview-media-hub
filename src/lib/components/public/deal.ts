// Pure helpers for the inner-page hero "deal" intro (docs/DESIGN.md "Public pages and blocks").
// Everything is seeded from the page's path, so the same page always deals the same hand.

/** A small, fast seeded generator (mulberry32) returning numbers in [0, 1). */
export function seededRandom(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** A stable 32-bit seed from a string (FNV-1a). */
export function hashSeed(text: string): number {
	let h = 0x811c9dc5;
	for (let i = 0; i < text.length; i++) {
		h ^= text.charCodeAt(i);
		h = Math.imul(h, 0x01000193);
	}
	return h >>> 0;
}

export interface DealCard {
	/** Final tilt in degrees, 2 to 7 either way. */
	rot: number;
	/** Starting skewY in degrees (8 to 0 as it lands), a slight bend. */
	bend: number;
	/** Scatter from the stack's centre, in fractions of the card's width and height. */
	dx: number;
	dy: number;
}

/** One entry per card. The last card is the front one and lands straight enough to be a hero. */
export function dealPlan(slug: string, count: number): DealCard[] {
	const rnd = seededRandom(hashSeed(`deal:${slug}`));
	return Array.from({ length: count }, (_, i) => {
		const sign = rnd() < 0.5 ? -1 : 1;
		const front = i === count - 1;
		return {
			rot: sign * (front ? 1 + rnd() * 2 : 2 + rnd() * 5),
			bend: 3 + rnd() * 5,
			dx: (rnd() - 0.5) * 0.14,
			dy: (rnd() - 0.5) * 0.06
		};
	});
}

/** A seeded shuffle that leaves the input alone. */
export function shuffleSeeded<T>(items: readonly T[], slug: string): T[] {
	const rnd = seededRandom(hashSeed(`order:${slug}`));
	const out = [...items];
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(rnd() * (i + 1));
		[out[i], out[j]] = [out[j], out[i]];
	}
	return out;
}

/** The page the deal is for: previews and trailing slashes read as the real page. */
export function dealSlug(pathname: string): string {
	return pathname.replace(/^\/preview/, '').replace(/\/+$/, '') || '/';
}

export interface DealGate {
	reducedMotion: boolean;
	saveData: boolean;
	slug: string;
	/** True when the visitor reached this page by back or forward. */
	history: boolean;
	alreadyPlayed: boolean;
	scrollY: number;
	preview: boolean;
}

/** Whether the deal may play: once per session per page, never on /try, home or history. */
export function mayDeal(g: DealGate): boolean {
	if (g.reducedMotion || g.saveData || g.history || g.alreadyPlayed || g.preview) return false;
	if (g.slug === '/' || g.slug === '/try' || g.slug.startsWith('/try/')) return false;
	return g.scrollY <= 50;
}
