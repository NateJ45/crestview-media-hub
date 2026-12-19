// The rota's one write door (callAction). The Sheet and its script are
// retired (2026-12-09, docs/ROTA-MASTER-PLAN.md A9): every rota write is answered by the hub
// (av-rota.ts, creative-rota.ts) and nothing here makes a request. The snapshot shape and its
// contract check stay: the mirror and the dev seed (fixtures/snapshot.json) speak it.
//

import fixture from '../../../fixtures/snapshot.json';
import {
	CONTRACT,
	CREATIVE_SLOT_KEYS,
	type Action,
	type ActionResult,
	type SheetTrainingJobKey,
	type Snapshot
} from '#lib/rota-types.js';
import { hubAvAction } from './av-rota.js';
import { hubCatalogAction } from './catalog.js';
import { hubServiceAction } from './service-templates.js';
import { cantMakeItSplit, hubCreativeAction } from './creative-rota.js';

export interface SheetEnv {
	/** The hub's database: every rota write is answered from its tables. */
	DB?: D1Database;
}

export class ContractError extends Error {
	constructor(public contract: unknown) {
		super(`Sheet sent contract ${String(contract)}, this app knows ${CONTRACT}`);
		this.name = 'ContractError';
	}
}

export class SheetError extends Error {
	constructor(
		message: string,
		public reason?: string
	) {
		super(message);
		this.name = 'SheetError';
	}
}

/** Throws ContractError unless the snapshot speaks a contract this app knows. */
export function checkContract(snap: unknown): Snapshot {
	const s = snap as Partial<Snapshot> | null;
	if (!s || typeof s !== 'object') throw new SheetError('Snapshot is not an object');
	if (s.contract !== CONTRACT) throw new ContractError(s.contract);
	if (typeof s.version !== 'string' || !Array.isArray(s.services) || !Array.isArray(s.people)) {
		throw new SheetError('Snapshot is missing version, services or people');
	}
	// Contract 1.7 (optional): an older Sheet sends neither. Anything unknown in them is dropped,
	// so a malformed list can never switch a column on.
	const out = s as Snapshot;
	const slots = Array.isArray(s.creativeSlots)
		? CREATIVE_SLOT_KEYS.filter((k) => s.creativeSlots!.includes(k))
		: [];
	if (slots.length) out.creativeSlots = slots;
	else delete out.creativeSlots;
	const jobs = Array.isArray(s.trainingJobs)
		? (['camera', 'sound', 'pro', 'stream', 'photo', 'video'] as const).filter((k) =>
				s.trainingJobs!.includes(k)
			)
		: [];
	if (jobs.length) out.trainingJobs = jobs as SheetTrainingJobKey[];
	else delete out.trainingJobs;
	// Contract 1.10 (optional): Roster S "Creative rota". An older script sends none: false.
	for (const p of out.people) {
		if (p.creativeRota !== true) delete p.creativeRota;
		// Contract 1.17: Roster D. A false is meaningful, so only a non-boolean is dropped.
		if (typeof p.getsRota !== 'boolean') delete p.getsRota;
	}
	// Contract 1.12 (optional): Roster T "Guardian". Anything but a short string is dropped.
	for (const p of out.people) {
		const g = typeof p.guardian === 'string' ? p.guardian.trim() : '';
		if (g && g.length <= 254) p.guardian = g;
		else delete p.guardian;
	}
	return out;
}

/**
 * True when two snapshot versions hold the same data. A version is "<pulledAt>#<hash>" and
 * pulledAt changes on every read, so only the hash after the last "#" is compared.
 */
export function sameData(a: string | null | undefined, b: string | null | undefined): boolean {
	if (!a || !b) return false;
	const hash = (v: string) => (v.includes('#') ? v.slice(v.lastIndexOf('#') + 1) : v);
	return hash(a) === hash(b);
}

/** The fixture snapshot (placeholder names), contract-checked: the seed for an empty dev database. */
export function fixtureSnapshot(): Snapshot {
	return checkContract(structuredClone(fixture));
}

/**
 * The one door for a rota write. Every AV write is answered by av-rota.ts (`hubAvAction`), Photo
 * and Video slots, their marks and Creative rota membership by creative-rota.ts, and "I can't make
 * it" is split between them. Anything else (there is nothing else since the Sheet was retired) is
 * refused. Never throws: failures come back as { ok:false }.
 */
export async function callAction(env: SheetEnv, action: Action): Promise<ActionResult> {
	const db = env.DB;
	if (!db) return { ok: false, reason: 'forbidden', message: 'No database' };
	if (action.action === 'cantMakeIt')
		return cantMakeItSplit(db, action, async (a) => (await hubAvAction(db, a))!);
	const catalogue = await hubCatalogAction(db, action);
	if (catalogue) return catalogue;
	const av = await hubAvAction(db, action);
	if (av) return av;
	const service = await hubServiceAction(db, action);
	if (service) return service;
	const creative = await hubCreativeAction(db, action);
	if (creative) return creative;
	return { ok: false, reason: 'forbidden', message: 'Not a rota action' };
}
