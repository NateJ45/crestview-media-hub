<script lang="ts">
	// Hub settings (rethought 2026-12-10, docs/ADMIN-RETHINK-PLAN.md "Setup", DESIGN.md "Hub
	// settings"): every setting saves the moment it changes, one at a time, through `?/set`
	// (src/lib/hub-setting-set.ts), and says so in a toast with Undo (which posts the old value
	// back). A switch saves on the press; a number, the player link and the name lists save when
	// the field is left with a new value; a face saves on the pick. No Save button, no note, no
	// draft: a change is live straight away. A setting this person may not change stays on the
	// page, switched off for them, with the reason. Earlier versions come back from the history.
	import { deserialize, type SubmitFunction } from '$app/forms';
	import { reloadPage } from '#lib/reload.js';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import { Field, SettingRow, SettingsGroup, Switch } from '#lib/components/ui/index.js';
	import SectionIndex, { type IndexSection } from '#lib/components/admin/SectionIndex.svelte';
	import LeaderPhotos from '#lib/components/content/LeaderPhotos.svelte';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import HistoryTable from '#lib/components/content/HistoryTable.svelte';
	import { toast } from '#lib/toast.svelte.js';
	import { PANEL_CHECKED_KEYS } from '#lib/hub-settings.js';
	import { settingCap, settingValue, type SettingKey } from '#lib/hub-setting-set.js';
	import { QUIET_WORDS } from '#lib/push-rules.js';
	import { PANELS, panelCheckedKey } from '#lib/panels/index.js';
	import { fmtAgo, lastSaved } from '../../../routes/(admin)/admin/format.js';
	import ShowMenu from './ShowMenu.svelte';
	import type { LinksData } from './types.js';

	let { data }: { data: LinksData } = $props();

	// ---- What is saved, and what is being typed ----
	/** Saved values as the page posts them ("1"/"0", a number, a link, names, JSON). */
	const saved = (k: SettingKey) => settingValue(data.settings, k);
	/** What a field holds while it is typed or saving; gone once the save lands. */
	let typed = $state<Partial<Record<SettingKey, string>>>({});
	/** The server's refusal, shown under the field it belongs to. */
	let problems = $state<Partial<Record<SettingKey, string>>>({});
	const v = (k: SettingKey) => typed[k] ?? saved(k);
	const on = (k: SettingKey) => v(k) === '1';
	const may = (k: SettingKey) => {
		const cap = settingCap(k);
		return !cap || can(page.data.myRoles, cap);
	};
	const LOCKED = 'Only a leader can change this one.';
	/** The one key saving now: only its control waits. */
	let busy = $state<SettingKey | null>(null);

	// ---- Saving one setting ----
	type Out = { message?: string; before?: string; unchanged?: boolean };
	async function post(key: SettingKey, value: string): Promise<Out> {
		const body = new FormData();
		body.set('key', key);
		body.set('value', value);
		const res = await fetch('?/set', {
			method: 'POST',
			body,
			headers: { 'x-sveltekit-action': 'true' }
		});
		const out = deserialize(await res.text());
		const d =
			out.type === 'success' || out.type === 'failure' ? (out.data as Out | undefined) : undefined;
		if (out.type !== 'success') throw new Error(d?.message ?? 'That did not save. Try again.');
		return d ?? {};
	}
	async function save(key: SettingKey, value: string) {
		if (value === saved(key)) {
			delete typed[key];
			delete problems[key];
			return;
		}
		typed[key] = value;
		busy = key;
		try {
			const out = await post(key, value);
			await reloadPage();
			delete typed[key];
			delete problems[key];
			if (out.unchanged) return;
			const before = out.before;
			toast.show({
				message: out.message ?? 'Saved.',
				tone: 'ok',
				duration: 10000,
				undo: before === undefined ? undefined : () => undo(key, before)
			});
		} catch (e) {
			const message = (e as Error).message;
			await reloadPage();
			// A switch goes back to what is saved; typed words stay, with the reason under them.
			if (fieldKinds.has(key)) problems[key] = message;
			else delete typed[key];
			toast.show({ message, tone: 'error' });
		} finally {
			busy = null;
		}
	}
	async function undo(key: SettingKey, before: string) {
		const out = await post(key, before);
		await reloadPage();
		delete typed[key];
		delete problems[key];
		toast.show({ message: out.message ?? 'Put back.', tone: 'ok' });
	}

	// Typed settings (not switches): they save on leaving the field, not on every key.
	const fieldKinds = new Set<SettingKey>([
		'liveEmbedUrl',
		'creativeLeads',
		'worshipLeads',
		'leaderPhotos',
		'voiceMinutesCap',
		'chatAiDailyCents',
		'chatAiPersonLimit',
		'coverCascadeHours',
		'orderLateHour'
	]);

	// ---- The index: five sections, each with where it stands ----
	let current = $state('watch');
	const faces = $derived(data.settings.leaderPhotos);
	const facesSet = $derived(data.leaderNames.filter((n) => faces[n]).length);
	const BOOTH_KEYS: SettingKey[] = [
		'checked.desk',
		'checked.slides',
		'checked.stream',
		'checked.order',
		...PANEL_CHECKED_KEYS.map((k) => `checked.${k}` as SettingKey)
	];
	const checkedCount = $derived(BOOTH_KEYS.filter((k) => on(k)).length);
	const onOff = (...keys: SettingKey[]) =>
		`${keys.filter((k) => on(k)).length} of ${keys.length} on`;
	const sections = $derived<IndexSection[]>([
		{
			id: 'watch',
			label: 'Watch page',
			summary: `Player ${saved('liveEmbedUrl') ? 'set' : 'not set'}`,
			problem: !!problems.liveEmbedUrl
		},
		{
			id: 'people',
			label: 'Leaders and faces',
			summary: `${facesSet} of ${data.leaderNames.length} faces set`,
			problem: !!(problems.creativeLeads || problems.worshipLeads || problems.leaderPhotos)
		},
		{
			id: 'chat',
			label: 'Chat',
			summary: on('teamChat') ? 'On' : 'Off',
			problem: !!(
				problems.voiceMinutesCap ||
				problems.chatAiDailyCents ||
				problems.chatAiPersonLimit
			)
		},
		{
			id: 'teams',
			label: 'Teams and cover',
			summary: onOff('youthAccount', 'teamFocus', 'coverCascade', 'bandRota'),
			problem: !!(problems.coverCascadeHours || problems.orderLateHour)
		},
		{
			id: 'marks',
			label: 'Checked at the booth',
			summary: `${checkedCount} of ${BOOTH_KEYS.length} checked`
		}
	]);

	// What the Subsplash switch can do right now: keys, then the last read (docs/REFERENCE.md "Subsplash feed").
	const subsplashLine = $derived.by(() => {
		const s = data.subsplash;
		if (!s.keys) return 'Needs setting up by an admin first. Until then, this changes nothing.';
		if (s.problem === 'reader-not-built')
			return "The keys are set, but the hub's Subsplash reader is still to be written from Subsplash's API documents.";
		if (s.problem && s.triedAt)
			return `The last read did not work (${fmtAgo(s.triedAt)}). The Watch page keeps what it had.`;
		if (s.okAt) return `Last read from Subsplash ${fmtAgo(s.okAt)}.`;
		return 'Turn it on and the next read happens within 15 minutes.';
	});

	// ---- History: bring an older version back ----
	let restoring = $state(false);
	const restore: SubmitFunction = () => {
		restoring = true;
		return async ({ result, update }) => {
			restoring = false;
			typed = {};
			problems = {};
			await update({ reset: false });
			const d = (result.type === 'success' || result.type === 'failure' ? result.data : null) as {
				message?: string;
			} | null;
			toast.show({
				message: d?.message ?? (result.type === 'success' ? 'Brought back.' : 'That did not work.'),
				tone: result.type === 'success' ? 'ok' : 'error'
			});
		};
	};
	const actionWords: Record<string, string> = {
		create: 'Built-in copy',
		save: 'Saved',
		publish: 'Went live',
		restore: 'Brought back an older version'
	};
</script>

{#snippet toggle(key: SettingKey, label: string, hint: string)}
	<SettingRow {label} hint={may(key) ? hint : `${hint} ${LOCKED}`}>
		<Switch
			box
			{label}
			name={key}
			disabled={!may(key) || busy === key}
			bind:checked={() => on(key), (x) => (typed[key] = x ? '1' : '0')}
			onchange={(x) => save(key, x ? '1' : '0')}
		/>
	</SettingRow>
{/snippet}

{#snippet field(
	key: SettingKey,
	label: string,
	hint: string,
	opts: { numeric?: boolean; url?: boolean } = {}
)}
	<SettingRow {label} hint={may(key) ? hint : `${hint} ${LOCKED}`} id="hs-{key}" stack>
		<Field
			{label}
			hideLabel
			id="hs-{key}"
			type={opts.url ? 'url' : 'text'}
			inputmode={opts.numeric ? 'numeric' : undefined}
			disabled={!may(key)}
			readonly={busy === key}
			error={problems[key] ?? null}
			bind:value={() => v(key), (x) => (typed[key] = x)}
			onchange={() => save(key, v(key).trim())}
		/>
	</SettingRow>
{/snippet}

<ContentHeader title={data.views.length > 1 ? 'Switches' : 'Links and checks'}>
	{#snippet primary()}<ShowMenu view="links" views={data.views} />{/snippet}
</ContentHeader>

<SectionIndex {sections} bind:current titled={false} label="Settings sections">
	{#snippet section(sec)}
		{#if sec.id === 'watch'}
			<SettingsGroup
				id="hs-watch"
				title="Watch page"
				sem="watch-player"
				state={saved('liveEmbedUrl') ? 'Set' : 'Not set'}
				tone={saved('liveEmbedUrl') ? 'ok' : 'neutral'}
			>
				{@render field(
					'liveEmbedUrl',
					'Embed address',
					"The live stream's embed address (Subsplash, Media, Embeds, Upcoming Live Stream). The Watch page plays it while a service is on.",
					{ url: true }
				)}
				{@render toggle(
					'subsplashFeed',
					'Subsplash feed',
					`Shows the latest sermons and the next live stream on the Watch page, read from Subsplash every 15 minutes. Nothing is sent to it. ${subsplashLine}`
				)}
			</SettingsGroup>
		{:else if sec.id === 'people'}
			<div class="stack" style="gap: var(--s-6)">
				<SettingsGroup
					id="hs-leads"
					title="Leaders the public pages name"
					sem="coordinators"
					state={saved('creativeLeads') && saved('worshipLeads') ? 'Set' : 'Not all set'}
					tone={saved('creativeLeads') && saved('worshipLeads') ? 'ok' : 'neutral'}
				>
					{@render field(
						'creativeLeads',
						'Creative team leads',
						'Who the Creative page tells people to find, with commas between. First names only.'
					)}
					{@render field(
						'worshipLeads',
						'Worship leaders',
						'Who the worship page tells people to find, with commas between. First names only.'
					)}
				</SettingsGroup>
				<SettingsGroup
					id="hs-faces"
					title="Who to look for"
					help="A face beside each leader's name on the home and Creative pages, so visitors know who to find after a service. Add the headshot in Pictures first, with its release ticked. A pick saves at once."
					sem="coordinators"
					state={`${facesSet} of ${data.leaderNames.length} set`}
					tone={facesSet === data.leaderNames.length ? 'ok' : 'neutral'}
					pad="body"
				>
					<LeaderPhotos
						names={data.leaderNames}
						photos={data.photos}
						error={problems.leaderPhotos ?? null}
						disabled={busy === 'leaderPhotos'}
						value={faces}
						onchange={(next) => save('leaderPhotos', JSON.stringify(next))}
					/>
				</SettingsGroup>
			</div>
		{:else if sec.id === 'chat'}
			<SettingsGroup
				id="hs-team-chat"
				title="Team chat"
				help="Adds Talk about this to shoots and events: a short conversation beside the thing it is about, for the people who can already see it. Leaders can read every conversation. Nothing is emailed."
				sem="booth-checks"
				state={on('teamChat') ? 'On' : 'Off'}
				tone={on('teamChat') ? 'ok' : 'neutral'}
			>
				{@render toggle(
					'teamChat',
					'Team chat',
					'Off hides chat everywhere. One tap turns it back off.'
				)}
				{@render toggle(
					'chatMinors',
					'Include under-18s',
					'Leave off until the church has agreed. While off, young people are in no conversation.'
				)}
				{@render toggle(
					'gifSearch',
					'GIF search',
					'Lets people search Giphy for a GIF in chat. The words they type go to Giphy, and results are locked to the G rating. Needs the Giphy key set on the Worker. The team shelf works either way.'
				)}
				{@render toggle(
					'chatDirect',
					'Direct messages',
					'Private messages between adults. Leaders cannot read them; a reported message is shown to leaders. Under-18s are never in them.'
				)}
				{@render toggle(
					'chatVoice',
					'Voice rooms',
					'Adds Join voice to the team rooms, Leaders and each Sunday crew room. Audio only, nothing is recorded. Needs the Realtime keys set on the Worker.'
				)}
				{@render field(
					'voiceMinutesCap',
					'Voice minutes a month',
					'Minutes per person in a call, added up. When the month reaches this, voice rests until the 1st. 20000 is far inside the free allowance.',
					{ numeric: true }
				)}
				{@render toggle(
					'chatHubRooms',
					'Rooms that make themselves',
					"Adds the hub's own rooms (announcements, help-desk, cover-and-swaps, job rooms, First Sundays...), the Hub's calm lines, slash commands, webhooks and workflows. Each kind of line can be switched off under Chat settings."
				)}
				{@render toggle(
					'chatAi',
					'AI helpers',
					"Adds @Hub (ask the hub's own guides), Catch me up, guide drafts from a thread, a panic card finder and a brief helper. They run only when a person asks, never in direct messages, and nothing they read or write is kept except a guide draft a leader chooses to save. Needs the Anthropic key set on the Worker and costs a little each time."
				)}
				{@render field(
					'chatAiDailyCents',
					'AI spend a day (cents)',
					'The helpers rest until tomorrow once their estimated cost reaches this. 25 is a quarter of a dollar. 0 stops them.',
					{ numeric: true }
				)}
				{@render field(
					'chatAiPersonLimit',
					'AI requests a person a day',
					'Each person may ask this many times a day, across all the helpers.',
					{ numeric: true }
				)}
			</SettingsGroup>
		{:else if sec.id === 'teams'}
			<SettingsGroup
				id="hs-teams"
				title="Teams and cover"
				help="Who sees what, and how open jobs are covered. Each one changes the hub for everyone at once."
				sem="booth-checks"
				state={onOff('youthAccount', 'teamFocus', 'coverCascade', 'bandRota')}
			>
				{@render toggle(
					'youthAccount',
					'Youth account',
					'Turn on only after church leadership has approved the youth Instagram and TikTok account. Shows the Youth board on the social desk and the youth roles on the Roles screen; off hides every youth option.'
				)}
				{@render toggle(
					'teamFocus',
					'Team focus',
					'Each person sees their own teams first on the pages that list them. Pages they may open stay under Other teams. Check people with What this person sees on the Roles screen before turning it on.'
				)}
				{@render toggle(
					'coverCascade',
					'Ask in turn',
					'Adds Ask in turn beside Ask on an open job: the hub asks the people who could cover one at a time, moving on after a no or when their time runs out. Asks show in the hub only, nobody is emailed. Off stops any that are running.'
				)}
				{@render field(
					'coverCascadeHours',
					'Hours each person gets',
					`1 to 48. Under 4 days to the Sunday it drops to 6 hours, under 2 days to 2. Nobody is asked ${QUIET_WORDS}.`,
					{ numeric: true }
				)}
				{@render field(
					'orderLateHour',
					'When an order change is late',
					'An hour from 12 to 23, the evening before the service: 18 is 6pm. After it, a change shown on the page is marked "Changed late" and the people on that service are asked to press "Seen it".',
					{ numeric: true }
				)}
				{@render toggle(
					'bandRota',
					'Worship band',
					"Turns on the band's schedule for the worship leaders and the public Worship page's band sign-up. A worship leader should read its words first."
				)}
			</SettingsGroup>
		{:else}
			<SettingsGroup
				id="hs-marks"
				title="Checked at the booth"
				help={'Switch one on once a leader has checked its words against the real booth. The "Being checked" label goes away.'}
				sem="booth-checks"
				state={`${checkedCount} of ${BOOTH_KEYS.length} checked`}
				tone={checkedCount === BOOTH_KEYS.length ? 'ok' : 'neutral'}
			>
				{@render toggle(
					'checked.desk',
					'Sound desk trainer',
					"The desk's controls and what they do."
				)}
				{@render toggle(
					'checked.slides',
					'Slides trainer',
					'The slides screen and the steps for a Sunday.'
				)}
				{@render toggle(
					'checked.stream',
					'Stream trainer',
					'The stream screen and what to watch for.'
				)}
				{@render toggle(
					'checked.order',
					'The usual order of service',
					'How each service usually runs, with what each job does.'
				)}
				{#each PANELS as p (p.id)}
					{@render toggle(
						`checked.${panelCheckedKey(p.id)}` as SettingKey,
						`${p.name} trainer`,
						"The panel's controls and what each one does."
					)}
				{/each}
			</SettingsGroup>
		{/if}
	{/snippet}
</SectionIndex>

<HistoryTable revisions={data.revisions} words={actionWords} submit={restore} busy={restoring} />
