// How far over a size limit a file is, in words ("4.3 MB over"). Shared by the upload endpoint,
// the single upload and the bulk queue so a too-big video says the same thing everywhere.

const MB = 1_000_000;

/** "4.3 MB", one decimal, never "0.0 MB" (the smallest overage reads "0.1 MB"). */
export function megabytes(bytes: number): string {
	const n = Math.max(0.1, Math.ceil((bytes / MB) * 10) / 10);
	return `${n % 1 === 0 ? n.toFixed(0) : n.toFixed(1)} MB`;
}

/** Words for a video over the limit: how far over, the limit, and the way out. */
export function videoOverWords(size: number, limit: number, short = false): string {
	const over = megabytes(size - limit);
	const lim = `${Math.round(limit / MB)} MB`;
	return short
		? `Too big: ${over} over the ${lim} limit`
		: `That video is ${over} over the ${lim} limit (it is ${megabytes(size)}). Trim it or export it smaller, then try again.`;
}
