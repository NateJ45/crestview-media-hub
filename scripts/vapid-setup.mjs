// Makes a web push (VAPID) key pair and hands it straight to `wrangler secret put`. The keys
// are never printed, never written to a file and never leave this process except into
// Wrangler. Run by a person, once (docs/SWITCH.md "Notifications to phones").
//
//   node scripts/vapid-setup.mjs --check     make a pair and throw it away (nothing stored)
//   node scripts/vapid-setup.mjs             store it; refuses if the secrets already exist
//   node scripts/vapid-setup.mjs --replace   store a new pair over the old one
import { spawnSync } from 'node:child_process';
import { webcrypto } from 'node:crypto';

const NAMES = ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'];
const args = process.argv.slice(2);

const pair = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
	'sign',
	'verify'
]);
const publicKey = Buffer.from(await webcrypto.subtle.exportKey('raw', pair.publicKey)).toString(
	'base64url'
);
const privateKey = (await webcrypto.subtle.exportKey('jwk', pair.privateKey)).d;
const values = { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey };

if (publicKey.length !== 87 || privateKey.length !== 43)
	throw new Error('The key pair came out the wrong shape.');
if (args.includes('--check')) {
	console.log('A key pair can be made here (65 and 32 bytes). Nothing was stored.');
	process.exit(0);
}

const wrangler = (a, input) =>
	spawnSync('npx', ['wrangler', ...a], {
		input,
		encoding: 'utf8',
		shell: process.platform === 'win32',
		stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'inherit']
	});

const list = wrangler(['secret', 'list']);
if (list.status !== 0) {
	console.error('Could not list the secrets. Run `npx wrangler login` first.');
	process.exit(1);
}
if (NAMES.some((n) => list.stdout.includes(n)) && !args.includes('--replace')) {
	console.error(
		'The VAPID secrets are already set. Replacing them silences every phone until it is switched\n' +
			'on again. If that is what you want: node scripts/vapid-setup.mjs --replace'
	);
	process.exit(1);
}
for (const name of NAMES) {
	if (wrangler(['secret', 'put', name], values[name]).status !== 0) {
		console.error(`Storing ${name} failed. Run this again with --replace once it is sorted.`);
		process.exit(1);
	}
	console.log(`Stored ${name}.`);
}
console.log('Done. Nothing sends until an admin switches it on at /admin/setup.');
