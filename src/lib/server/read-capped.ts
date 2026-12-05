// Read a stream, a request body or a compressed block only up to a byte cap, and give up the
// moment it would pass it (the rest is never read or unpacked). Used by the Word and PDF readers
// and the machine endpoints (/api/hook, /api/worship-docs, /csp-report), so a small upload or
// request that grows huge cannot fill a Worker's memory. No dependency: Workers and Node both
// have DecompressionStream.

/** Every byte of `stream`, or null once it passes `max` (the stream is then cancelled). */
export async function readCapped(
	stream: ReadableStream<Uint8Array> | null,
	max: number
): Promise<Uint8Array | null> {
	if (!stream) return new Uint8Array(0);
	const reader = stream.getReader();
	const parts: Uint8Array[] = [];
	let total = 0;
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			total += value.length;
			if (total > max) {
				await reader.cancel().catch(() => {});
				return null;
			}
			parts.push(value);
		}
	} catch {
		return null;
	} finally {
		reader.releaseLock();
	}
	if (parts.length === 1) return parts[0];
	const out = new Uint8Array(total);
	let at = 0;
	for (const p of parts) {
		out.set(p, at);
		at += p.length;
	}
	return out;
}

/** Deflate data unpacked, or null when it is broken or unpacks to more than `max` bytes. */
export async function inflateCapped(
	data: Uint8Array,
	format: 'deflate' | 'deflate-raw',
	max: number
): Promise<Uint8Array | null> {
	const stream = new Blob([data as BlobPart])
		.stream()
		.pipeThrough(new DecompressionStream(format)) as ReadableStream<Uint8Array>;
	return readCapped(stream, max);
}

/**
 * A request body as text, or null when it is (or says it is) over `max` bytes. A declared
 * Content-Length over the cap is refused before a byte is read.
 */
export async function bodyText(request: Request, max: number): Promise<string | null> {
	const declared = Number(request.headers.get('content-length') ?? '');
	if (Number.isFinite(declared) && declared > max) return null;
	const bytes = await readCapped(request.body, max);
	return bytes ? new TextDecoder().decode(bytes) : null;
}
