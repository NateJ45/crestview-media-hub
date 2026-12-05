#!/usr/bin/env node
// The Crestview booth bridge (README.md beside this file). Reads OBS, ProPresenter and the X32 on
// the booth network, read only, and sends small status messages out to the hub over one signed
// WebSocket. Nothing on the booth network is opened to the internet.
//
//   node bridge.mjs                 uses config.json beside this file
//   node bridge.mjs --config <file> another config file
//   node bridge.mjs --fake          a pretend Sunday, no gear needed (still needs hubUrl and secret)
//   node bridge.mjs --check         reads the config and says what it would connect to, then stops
//
// The secret can also come from the environment (BOOTH_BRIDGE_SECRET), so it need not sit in the
// file. It is never printed.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HubLink, Reporter } from './src/hub.mjs';
import { ObsAdapter } from './src/adapters/obs.mjs';
import { ProPresenterAdapter } from './src/adapters/propresenter.mjs';
import { X32Adapter } from './src/adapters/x32.mjs';
import { CommandGate } from './src/commands.mjs';
import { FakeBooth } from './src/adapters/fake.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const configPath = args.includes('--config')
	? args[args.indexOf('--config') + 1]
	: join(here, 'config.json');

const log = (s) => console.log(`${new Date().toISOString()} ${s}`);

let config;
try {
	config = JSON.parse(readFileSync(configPath, 'utf8'));
} catch (e) {
	console.error(
		`Could not read ${configPath}: ${e.message}. Copy config.example.json to config.json first.`
	);
	process.exit(1);
}
const secret = process.env.BOOTH_BRIDGE_SECRET || config.secret || '';

if (flag('--check')) {
	const on = (k) => (config[k]?.enabled ? 'on' : 'off');
	log(`Hub: ${config.hubUrl || '(missing)'}; secret ${secret ? 'set' : 'MISSING'}`);
	log(`OBS ${on('obs')}, ProPresenter ${on('propresenter')}, X32 ${on('x32')}`);
	process.exit(config.hubUrl && secret ? 0 : 1);
}

const hub = new HubLink({ url: config.hubUrl, secret, log });
const reporters = [];
const reporter = () => {
	const r = new Reporter((m) => hub.send(m));
	reporters.push(r);
	return r;
};
hub.onopen = () => reporters.forEach((r) => r.last && hub.send(r.last));
const event = (m) => hub.send(m);

const adapters = [];
if (flag('--fake')) {
	const obs = reporter();
	const pp = reporter();
	const x32 = reporter();
	const route = { 'obs.status': obs, 'pp.status': pp, 'x32.status': x32 };
	adapters.push(new FakeBooth({ report: (m) => route[m.type].report(m), event }));
	log('Fake mode: a pretend Sunday, no gear');
} else {
	if (config.obs?.enabled) {
		const r = reporter();
		adapters.push(new ObsAdapter(config.obs, { report: (m) => r.report(m), event, log }));
	}
	if (config.propresenter?.enabled) {
		const r = reporter();
		const pl = reporter();
		const pp = new ProPresenterAdapter(config.propresenter, {
			report: (m) => r.report(m),
			reportPlaylist: (m) => pl.report(m),
			log
		});
		adapters.push(pp);
		// The hub's one command, a stage message: signature, age and repeat are checked first.
		const gate = new CommandGate(secret);
		hub.oncommand = (raw) => {
			const cmd = gate.accept(raw);
			if (cmd) void pp.stage(cmd.op, cmd.text);
			else log('A command from the hub was refused (unsigned, old, repeated or the wrong shape)');
		};
	}
	if (config.x32?.enabled) {
		const r = reporter();
		adapters.push(new X32Adapter(config.x32, { report: (m) => r.report(m), log }));
	}
	if (!adapters.length) log('Nothing is switched on in the config; the hub will only see the link');
}

hub.start();
for (const a of adapters) a.start();
log(`Bridge running (${adapters.length} reader${adapters.length === 1 ? '' : 's'})`);

const stop = () => {
	for (const a of adapters) a.stop();
	for (const r of reporters) r.stop();
	hub.stop();
	setTimeout(() => process.exit(0), 200);
};
// The booth PC is left on and nobody watches this window: an unexpected error is logged and the
// readers carry on (each reconnects by itself) instead of the bridge stopping.
process.on('uncaughtException', (e) => log(`Unexpected error, carrying on: ${e?.message ?? e}`));
process.on('unhandledRejection', (e) => log(`Unexpected error, carrying on: ${e?.message ?? e}`));
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
