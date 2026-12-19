// What /admin answers in the AV fields for someone who leads Creative and not AV: nothing. The fields
// stay (a tab open on an older build reads them), the AV desk's data is never read for them.
import type { overviewData } from './admin-data.js';

type Overview = Awaited<ReturnType<typeof overviewData>>;

export function noAvNeeds(today: string) {
	const overview: Overview = {
		today,
		weeks: [],
		confirmCard: { date: null, cant: [] } as unknown as Overview['confirmCard'],
		cover: null,
		openCount: 0,
		onRotaCount: 0,
		signIns: [],
		signedIn: 0,
		signedInThisMonth: 0,
		weekStats: [] as unknown as Overview['weekStats'],
		jobStats: [],
		trainStats: [],
		trainedCount: 0,
		changes: [],
		syncedAt: '',
		inTurn: false
	};
	return {
		...overview,
		leadsAv: false,
		others: [],
		dayOf: null,
		milestones: [],
		safeguarding: { soon: [], lapsed: [] },
		mailProblems: [],
		enquiries: [],
		offers: [],
		learn: [],
		signOffs: [],
		feedback: 0,
		faults: [],
		chatReports: [],
		chatAsks: [],
		misses: [],
		gaps: [],
		noGuardian: [],
		swaps: [],
		flags: 0,
		clips: 0,
		interests: [],
		events: [],
		requests: [],
		back: [],
		licences: [],
		childAsks: [],
		shoots: [],
		upkeep: [],
		prep: [],
		band: [],
		orderAlerts: [],
		youth: { waiting: [], endedPosted: 0 },
		canEdit: false,
		canApprove: false
	};
}
