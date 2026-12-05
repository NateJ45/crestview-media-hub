// The outside services the hub can read (README "Hub integrations"). Each has ONE switch, off
// until an admin turns it on (/admin/setup/integrations, integrations.manage); most also need a
// Worker secret by name, which Nathan sets (docs/SWITCH.md). Words here are what the Setup
// screen shows. Pure; tested in hub-services.spec.ts.

export const HUB_SERVICES = [
	{
		key: 'stageMessage',
		name: 'Stage message',
		what: 'A leader or the live caller sends a short line to the ProPresenter stage display, and clears it. The only thing the booth link ever sends to the booth.',
		secrets: ['BRIDGE_SECRET (sidecar)']
	},
	{
		key: 'ppChecks',
		name: 'ProPresenter playlist checks',
		what: "Says when Sunday's playlist is loaded and names differences from the order of worship. Titles only, never slide words.",
		secrets: []
	},
	{
		key: 'pcoExtras',
		name: 'Planning Center extras',
		what: 'Plan times, a decline noticed, room bookings and check-in counts. Never people, notes or giving.',
		secrets: ['PCO_APP_ID', 'PCO_SECRET']
	},
	{
		key: 'subsplashEvents',
		name: 'Subsplash sermon and live lines',
		what: 'A line when a new sermon appears or a live time starts, from what the Subsplash feed already holds.',
		secrets: []
	},
	{
		key: 'youtubeEvents',
		name: 'YouTube live lines',
		what: 'Live started, the peak watching and replay ready, from the stream report source. Counts only.',
		secrets: ['YOUTUBE_API_KEY', 'YOUTUBE_CHANNEL_ID']
	},
	{
		key: 'weather',
		name: 'Weather for outdoor events',
		what: 'A forecast line the day before an event whose place says outdoors. Open-Meteo, no key.',
		secrets: ['WEATHER_LAT', 'WEATHER_LON']
	},
	{
		key: 'monitor',
		name: 'Website and stream page checks',
		what: 'Looks at the church website and the stream page every pull and tells Leaders when one is down or back.',
		secrets: ['WATCH_MONITOR_URL (optional)']
	},
	{
		key: 'bibleCards',
		name: 'Bible reference cards',
		what: 'A reference typed in a message ("John 3:16") can show the NIV words, under the API.Bible rules.',
		secrets: ['BIBLE_API_KEY']
	},
	{
		key: 'songSummary',
		name: 'Monthly songs-used summary',
		what: 'A reminder on the 1st with how many songs were used last month. Never CCLI.',
		secrets: []
	}
] as const;

/** Where a service stands before its switch: the words a leader reads, never a secret's name. */
export const SERVICE_STATE = {
	on: 'On',
	ready: 'Ready to switch on',
	setup: 'Needs setting up by an admin first',
	bridge: 'Needs the booth PC connected first'
} as const;
export type ServiceState = keyof typeof SERVICE_STATE;

/** The Worker settings a service cannot run without: its `secrets` minus the optional ones and
 * the ones kept on the sidecar (the hub cannot see those; the booth PC being heard stands in). */
export function requiredSecrets(secrets: readonly string[]): string[] {
	return secrets.filter((s) => !s.includes('('));
}

/**
 * What a service's row says and whether its switch may go on. `has` answers "is this Worker
 * setting present" by name; `bridgeHeard` is whether the booth PC has ever connected (the stage
 * message has nothing to send to otherwise). A service that is on can always be switched off.
 */
export function serviceState(
	service: { key: string; secrets: readonly string[] },
	enabled: boolean,
	has: (name: string) => boolean,
	bridgeHeard: boolean
): { state: ServiceState; canSwitchOn: boolean } {
	const missing = requiredSecrets(service.secrets).some((n) => !has(n));
	const needsBridge = service.key === 'stageMessage' && !bridgeHeard;
	const canSwitchOn = !missing && !needsBridge;
	if (enabled) return { state: 'on', canSwitchOn };
	if (missing) return { state: 'setup', canSwitchOn };
	if (needsBridge) return { state: 'bridge', canSwitchOn };
	return { state: 'ready', canSwitchOn };
}

export type ServiceKey = (typeof HUB_SERVICES)[number]['key'];
export const SERVICE_KEYS: readonly ServiceKey[] = HUB_SERVICES.map((s) => s.key);
export const isServiceKey = (v: unknown): v is ServiceKey => SERVICE_KEYS.includes(v as ServiceKey);
