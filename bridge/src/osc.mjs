// A tiny OSC 1.0 codec, just what the X32 needs: an address, then int32, float32 and string
// arguments. Strings are NUL-terminated and padded to a multiple of 4 bytes; numbers are big
// endian. No dependency.

const pad4 = (n) => (n + 3) & ~3;

function oscString(s) {
	const raw = Buffer.from(s, 'utf8');
	const out = Buffer.alloc(pad4(raw.length + 1));
	raw.copy(out);
	return out;
}

/**
 * One OSC message as bytes.
 * @param {string} address
 * @param {{ type: 'i' | 'f' | 's', value: number | string }[]} [args]
 */
export function encodeOsc(address, args = []) {
	const parts = [oscString(address), oscString(',' + args.map((a) => a.type).join(''))];
	for (const a of args) {
		if (a.type === 's') parts.push(oscString(String(a.value)));
		else {
			const b = Buffer.alloc(4);
			if (a.type === 'i') b.writeInt32BE(Number(a.value));
			else b.writeFloatBE(Number(a.value));
			parts.push(b);
		}
	}
	return Buffer.concat(parts);
}

function readString(buf, at) {
	const end = buf.indexOf(0, at);
	if (end < 0) throw new Error('OSC string not terminated');
	return { value: buf.toString('utf8', at, end), next: pad4(end + 1) };
}

/**
 * Bytes to {address, args}; throws on anything malformed (the caller ignores it).
 * @param {Buffer} buf
 */
export function decodeOsc(buf) {
	const a = readString(buf, 0);
	if (!a.value.startsWith('/')) throw new Error('not an OSC address');
	if (a.next >= buf.length) return { address: a.value, args: [] };
	const t = readString(buf, a.next);
	if (!t.value.startsWith(',')) throw new Error('no OSC type tags');
	let at = t.next;
	const args = [];
	for (const type of t.value.slice(1)) {
		if (type === 's') {
			const s = readString(buf, at);
			args.push(s.value);
			at = s.next;
		} else if (type === 'i') {
			args.push(buf.readInt32BE(at));
			at += 4;
		} else if (type === 'f') {
			args.push(buf.readFloatBE(at));
			at += 4;
		} else if (type === 'b') {
			const len = buf.readInt32BE(at);
			at = pad4(at + 4 + len);
			args.push(null);
		} else throw new Error(`OSC type ${type} not handled`);
	}
	return { address: a.value, args };
}
