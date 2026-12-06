<script lang="ts">
	// Hub settings: the three Google Form links and the "Being checked" marks, in one plain
	// form. A setting has no draft: Save publishes at once, so there is one button and the
	// "What did you change?" sheet. Earlier versions can be brought back from the history.
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { Field, Hidden } from '#lib/components/ui/index.js';
	import SectionIndex, { type IndexSection } from '#lib/components/admin/SectionIndex.svelte';
	import SettingsGroup from '#lib/components/ui/SettingsGroup.svelte';
	import LeaderPhotos from '#lib/components/content/LeaderPhotos.svelte';
	import ContentEditor from '#lib/components/content/ContentEditor.svelte';
	import EditorFrame from '#lib/components/content/EditorFrame.svelte';
	import HistoryTable from '#lib/components/content/HistoryTable.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import SaveSheet from '#lib/editor/SaveSheet.svelte';
	import ToggleRow from '#lib/components/content/ToggleRow.svelte';
	import { barActions, docState } from '#lib/editor/doc-state.js';
	import { toast } from '#lib/toast.svelte.js';
	import { useUnsavedGuard } from '#lib/editor/unsaved.svelte.js';
	import { PANEL_CHECKED_KEYS, type HubSettings } from '#lib/hub-settings.js';
	import { PANELS, panelCheckedKey } from '#lib/panels/index.js';
	import { fmtAgo, lastSaved } from '../../format.js';
	import type { PageProps } from './$types';

	type FormShape = {
		message?: string;
		stale?: boolean;
		problems?: { field: string; message: string }[];
		updatedAt?: string;
		restored?: boolean;
		values?: HubSettings & { note: string };
	} | null;

	let { data, form }: PageProps = $props();
	const f = $derived(form as FormShape);
	const problem = (field: string) => f?.problems?.find((p) => p.field === field)?.message ?? null;

	/** The panel marks of a saved or posted `checked` map, by `panel-<id>` key. */
	function marksOf(c: Partial<Record<string, boolean>>): Record<string, boolean> {
		return Object.fromEntries(PANEL_CHECKED_KEYS.map((k) => [k, !!c[k]]));
	}
	const panelsChanged = (a: Record<string, boolean>, b: Record<string, boolean>) =>
		PANEL_CHECKED_KEYS.some((k) => !!a[k] !== !!b[k]);

	const snap = (s: HubSettings) => ({
		join: s.joinFormUrl,
		training: s.trainingFormUrl,
		problem: s.problemFormUrl,
		player: s.liveEmbedUrl,
		desk: s.checked.desk,
		slides: s.checked.slides,
		stream: s.checked.stream,
		order: s.checked.order,
		panels: marksOf(s.checked),
		youth: s.youthAccount,
		focus: s.teamFocus,
		chat: s.teamChat,
		chatMinors: s.chatMinors,
		gifSearch: s.gifSearch,
		chatDirect: s.chatDirect,
		voice: s.chatVoice,
		hubRooms: s.chatHubRooms,
		ai: s.chatAi,
		aiCents: String(s.chatAiDailyCents),
		aiPerson: String(s.chatAiPersonLimit),
		voiceCap: String(s.voiceMinutesCap),
		cascade: s.coverCascade,
		cascadeHours: String(s.coverCascadeHours),
		feed: s.subsplashFeed,
		leads: s.creativeLeads.join(', '),
		faces: JSON.stringify(s.leaderPhotos)
	});
	const first = untrack(() => snap(data.settings));
	let saved = $state(first);
	const start = untrack(() => (form as FormShape)?.values);
	let join = $state(start?.joinFormUrl ?? first.join);
	let training = $state(start?.trainingFormUrl ?? first.training);
	let problemUrl = $state(start?.problemFormUrl ?? first.problem);
	let player = $state(start?.liveEmbedUrl ?? first.player);
	let desk = $state(start?.checked.desk ?? first.desk);
	let slides = $state(start?.checked.slides ?? first.slides);
	let stream = $state(start?.checked.stream ?? first.stream);
	let order = $state(start?.checked.order ?? first.order);
	// The panel trainers' marks (`panel-<id>`), one per panel in src/lib/panels.
	let panels = $state<Record<string, boolean>>(
		start?.checked ? marksOf(start.checked) : { ...first.panels }
	);
	let youth = $state(start?.youthAccount ?? first.youth);
	let focus = $state(start?.teamFocus ?? first.focus);
	let chat = $state(start?.teamChat ?? first.chat);
	let chatMinors = $state(start?.chatMinors ?? first.chatMinors);
	let gifSearch = $state(start?.gifSearch ?? first.gifSearch);
	let chatDirect = $state(start?.chatDirect ?? first.chatDirect);
	let voice = $state(start?.chatVoice ?? first.voice);
	let hubRooms = $state(start?.chatHubRooms ?? first.hubRooms);
	let ai = $state(start?.chatAi ?? first.ai);
	let aiCents = $state(
		start?.chatAiDailyCents !== undefined ? String(start.chatAiDailyCents) : first.aiCents
	);
	let aiPerson = $state(
		start?.chatAiPersonLimit !== undefined ? String(start.chatAiPersonLimit) : first.aiPerson
	);
	let voiceCap = $state(
		start?.voiceMinutesCap !== undefined ? String(start.voiceMinutesCap) : first.voiceCap
	);
	let cascade = $state(start?.coverCascade ?? first.cascade);
	let cascadeHours = $state(
		start?.coverCascadeHours !== undefined ? String(start.coverCascadeHours) : first.cascadeHours
	);
	let feed = $state(start?.subsplashFeed ?? first.feed);
	let leads = $state(start?.creativeLeads?.join(', ') ?? first.leads);
	let faces = $state<Record<string, string>>(
		untrack(() => start?.leaderPhotos ?? data.settings.leaderPhotos)
	);
	const facesSet = $derived(data.leaderNames.filter((n) => faces[n]).length);
	let note = $state('');
	let base = $state(untrack(() => data.doc?.updatedAt ?? ''));
	let saveOpen = $state(false);
	let submitting = $state(false);

	const dirty = $derived(
		join !== saved.join ||
			training !== saved.training ||
			problemUrl !== saved.problem ||
			player !== saved.player ||
			desk !== saved.desk ||
			slides !== saved.slides ||
			stream !== saved.stream ||
			order !== saved.order ||
			panelsChanged(panels, saved.panels) ||
			youth !== saved.youth ||
			focus !== saved.focus ||
			chat !== saved.chat ||
			chatMinors !== saved.chatMinors ||
			gifSearch !== saved.gifSearch ||
			chatDirect !== saved.chatDirect ||
			voice !== saved.voice ||
			hubRooms !== saved.hubRooms ||
			ai !== saved.ai ||
			aiCents !== saved.aiCents ||
			aiPerson !== saved.aiPerson ||
			voiceCap !== saved.voiceCap ||
			cascade !== saved.cascade ||
			cascadeHours !== saved.cascadeHours ||
			feed !== saved.feed ||
			leads !== saved.leads ||
			JSON.stringify(faces) !== saved.faces
	);
	const guard = useUnsavedGuard(() => dirty);
	const bad = (...fields: string[]) => fields.some((x) => !!problem(x));
	const onOff = (...v: boolean[]) => `${v.filter(Boolean).length} of ${v.length} on`;
	// The index: five sections, each says where it stands and whether it has unsaved changes.
	let current = $state('forms');
	const linksSet = $derived([join, training, problemUrl].filter((u) => u.trim()).length);
	const checkedTotal = 4 + PANEL_CHECKED_KEYS.length;
	const checkedCount = $derived(
		[desk, slides, stream, order, ...Object.values(panels)].filter(Boolean).length
	);
	const sections = $derived<IndexSection[]>([
		{
			id: 'forms',
			label: 'Forms and Watch page',
			summary: `${linksSet} of 3 links, player ${player.trim() ? 'set' : 'not set'}`,
			changed:
				join !== saved.join ||
				training !== saved.training ||
				problemUrl !== saved.problem ||
				player !== saved.player ||
				feed !== saved.feed,
			problem: bad(
				'joinFormUrl',
				'trainingFormUrl',
				'problemFormUrl',
				'liveEmbedUrl',
				'subsplashFeed'
			)
		},
		{
			id: 'people',
			label: 'Leaders and faces',
			summary: `${facesSet} of ${data.leaderNames.length} faces set`,
			changed: leads !== saved.leads || JSON.stringify(faces) !== saved.faces,
			problem: bad('creativeLeads', 'leaderPhotos')
		},
		{
			id: 'chat',
			label: 'Chat',
			summary: chat ? 'On' : 'Off',
			changed:
				chat !== saved.chat ||
				chatMinors !== saved.chatMinors ||
				gifSearch !== saved.gifSearch ||
				chatDirect !== saved.chatDirect ||
				voice !== saved.voice ||
				hubRooms !== saved.hubRooms ||
				ai !== saved.ai ||
				aiCents !== saved.aiCents ||
				aiPerson !== saved.aiPerson ||
				voiceCap !== saved.voiceCap,
			problem: bad(
				'teamChat',
				'chatMinors',
				'gifSearch',
				'chatDirect',
				'chatVoice',
				'chatHubRooms',
				'chatAi',
				'chatAiDailyCents',
				'chatAiPersonLimit',
				'voiceMinutesCap'
			)
		},
		{
			id: 'teams',
			label: 'Teams and cover',
			summary: onOff(youth, focus, cascade),
			changed:
				youth !== saved.youth ||
				focus !== saved.focus ||
				cascade !== saved.cascade ||
				cascadeHours !== saved.cascadeHours,
			problem: bad('youthAccount', 'teamFocus', 'coverCascade', 'coverCascadeHours')
		},
		{
			id: 'marks',
			label: 'Checked at the booth',
			summary: `${checkedCount} of ${checkedTotal} checked`,
			changed:
				desk !== saved.desk ||
				slides !== saved.slides ||
				stream !== saved.stream ||
				order !== saved.order ||
				panelsChanged(panels, saved.panels)
		}
	]);

	// The state chips on the group headings, from what is typed now, so the page reads at a glance.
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

	// Settings have no draft: a saved copy is always live, so the doc is "published, no changes".
	const dstate = $derived(
		docState({
			doc: data.doc ? { status: 'published', hasChanges: false } : null,
			dirty,
			hasBuiltIn: true
		})
	);
	const acts = $derived({
		...barActions(dstate.key, { canPublish: true, hasPreview: false }),
		saveDraft: { enabled: false, reason: 'Settings go live when saved.' }
	});
	const menu = $derived(data.revisions.length ? [{ label: 'History', href: '#history' }] : []);

	const submit: SubmitFunction = ({ action, cancel }) => {
		// Archive and restore would drop or replace the typed words: wait until they are saved or undone.
		if (dirty && (action.search.startsWith('?/archive') || action.search.startsWith('?/restore'))) {
			cancel();
			toast.show({ message: 'Save or undo your changes first.', tone: 'info' });
			return;
		}
		submitting = true;
		return async ({ result, update }) => {
			submitting = false;
			if (result.type === 'success') {
				const d = result.data as { updatedAt?: string; restored?: boolean } | undefined;
				saveOpen = false;
				note = '';
				await invalidateAll();
				toast.show({
					message: d?.restored ? 'Brought back that version.' : 'Saved. The change is live.',
					tone: 'ok'
				});
				if (d?.restored) {
					const s = snap(data.settings);
					join = s.join;
					training = s.training;
					problemUrl = s.problem;
					player = s.player;
					desk = s.desk;
					slides = s.slides;
					stream = s.stream;
					order = s.order;
					panels = { ...s.panels };
					youth = s.youth;
					focus = s.focus;
					chat = s.chat;
					chatMinors = s.chatMinors;
					gifSearch = s.gifSearch;
					chatDirect = s.chatDirect;
					voice = s.voice;
					ai = s.ai;
					aiCents = s.aiCents;
					aiPerson = s.aiPerson;
					voiceCap = s.voiceCap;
					hubRooms = s.hubRooms;
					cascade = s.cascade;
					cascadeHours = s.cascadeHours;
					feed = s.feed;
					leads = s.leads;
					faces = JSON.parse(s.faces);
				}
				saved = {
					join,
					training,
					problem: problemUrl,
					player,
					desk,
					slides,
					stream,
					order,
					panels: { ...panels },
					youth,
					focus,
					chat,
					chatMinors,
					gifSearch,
					chatDirect,
					voice,
					ai,
					aiCents,
					aiPerson,
					voiceCap,
					hubRooms,
					cascade,
					cascadeHours,
					feed,
					leads,
					faces: JSON.stringify(faces)
				};
				base = d?.updatedAt ?? data.doc?.updatedAt ?? base;
				await update({ reset: false, invalidateAll: false });
			} else {
				await update({ reset: false });
				// A problem with the note keeps the sheet open; a problem beside a field closes it.
				saveOpen = result.type === 'failure' && !!problem('note');
			}
		};
	};

	const actionWords: Record<string, string> = {
		create: 'Built-in copy',
		save: 'Saved',
		publish: 'Went live',
		restore: 'Brought back an older version'
	};
</script>

<svelte:window onbeforeunload={guard.onUnload} />

<ContentEditor
	title="Hub settings"
	back={{ href: '/admin/content', label: 'All content' }}
	bar={{
		state: dstate,
		actions: acts,
		saved: data.doc ? lastSaved(data.doc.updatedAt) : '',
		onPublish: () => (saveOpen = true),
		publishLabel: 'Save',
		menu,
		busy: submitting,
		single: true
	}}
>
	<EditorFrame
		state={dstate}
		saved={data.doc ? lastSaved(data.doc.updatedAt) : ''}
		by={data.doc?.updatedBy ?? ''}
		published={data.doc?.published
			? { by: data.doc.published.by, when: fmtAgo(data.doc.published.at) }
			: null}
		visibility="Everyone who uses the hub sees these. Saving makes the change live straight away: there is no draft."
		label="About these settings"
	>
		{#if f?.message && !f.updatedAt}<Notice bad={!!f.problems?.length || f.stale}>
				{f.message}
			</Notice>{/if}

		<form method="POST" action="?/save" class="stack" style="gap: var(--s-5)" use:enhance={submit}>
			<Hidden fields={{ baseUpdatedAt: base }} />

			<p style="margin: 0; color: var(--ink3); max-width: 72ch">
				Form links, the Watch page player, leaders and faces, the chat and team switches, and which
				pages still say they are being checked. Saving changes what people see straight away.
			</p>
			<SectionIndex {sections} bind:current titled={false} label="Settings sections">
				{#snippet section(sec)}
					{#if sec.id === 'forms'}
						<div class="stack" style="gap: var(--s-6)">
							<SettingsGroup
								id="hs-forms"
								title="Form links"
								help="The Google Forms people use when the in-hub versions are off."
								sem="form-links"
								state={`${linksSet} of 3 set`}
								tone={linksSet === 3 ? 'ok' : 'neutral'}
								pad="body"
							>
								<Field
									type="url"
									label="Join the team form"
									id="hs-join"
									name="joinFormUrl"
									bind:value={join}
									error={problem('joinFormUrl')}
									hint={'Where "Fill in the join form" and "Copy join link" go.'}
								/>
								<Field
									type="url"
									label="What can you do? (training) form"
									id="hs-training"
									name="trainingFormUrl"
									bind:value={training}
									error={problem('trainingFormUrl')}
									hint="The form people use to say what they are trained to do, when the in-app one is off."
								/>
								<Field
									type="url"
									label="Something went wrong on Sunday form"
									id="hs-problem"
									name="problemFormUrl"
									bind:value={problemUrl}
									error={problem('problemFormUrl')}
									hint={'Where "Something\'s wrong?" goes, when the in-app one is off.'}
								/>
							</SettingsGroup>
							<SettingsGroup
								id="hs-watch"
								title="Watch page"
								sem="watch-player"
								state={player.trim() ? 'Set' : 'Not set'}
								tone={player.trim() ? 'ok' : 'neutral'}
								pad="body"
							>
								<Field
									type="url"
									label="Embed address"
									id="hs-player"
									name="liveEmbedUrl"
									bind:value={player}
									error={problem('liveEmbedUrl')}
									hint="The live stream's embed address (Subsplash, Media, Embeds, Upcoming Live Stream). The Watch page plays it while a service is on."
								/>
								<div id="hs-subsplash">
									<ToggleRow
										label="Subsplash feed"
										id="hs-subsplash-on"
										name="subsplashFeed"
										bind:checked={feed}
										error={problem('subsplashFeed')}
										hint="Shows the latest sermons and the next live stream on the Watch page, read from Subsplash every 15 minutes. Nothing is sent to it. {subsplashLine}"
									/>
								</div>
							</SettingsGroup>
						</div>
					{:else if sec.id === 'people'}
						<div class="stack" style="gap: var(--s-6)">
							<SettingsGroup
								id="hs-creative"
								title="Creative team leads"
								sem="coordinators"
								state={leads.trim() ? 'Set' : 'Not set'}
								tone={leads.trim() ? 'ok' : 'neutral'}
								pad="body"
							>
								<Field
									label="First names"
									id="hs-leads"
									name="creativeLeads"
									bind:value={leads}
									error={problem('creativeLeads')}
									hint="Who the Creative page tells people to find, with commas between. First names only."
								/>
							</SettingsGroup>
							<SettingsGroup
								id="hs-faces"
								title="Who to look for"
								help="A face beside each leader's name on the home and Creative pages, so visitors know who to find after a service. Add the headshot in Pictures first, with its release ticked."
								sem="coordinators"
								state={`${facesSet} of ${data.leaderNames.length} set`}
								tone={facesSet === data.leaderNames.length ? 'ok' : 'neutral'}
								pad="body"
							>
								<LeaderPhotos
									names={data.leaderNames}
									photos={data.photos}
									error={problem('leaderPhotos')}
									bind:value={faces}
								/>
							</SettingsGroup>
						</div>
					{:else if sec.id === 'chat'}
						<SettingsGroup
							id="hs-team-chat"
							title="Team chat"
							help="Adds Talk about this to shoots and events: a short conversation beside the thing it is about, for the people who can already see it. Leaders can read every conversation. Nothing is emailed."
							sem="booth-checks"
							state={chat ? 'On' : 'Off'}
							tone={chat ? 'ok' : 'neutral'}
							pad="body"
						>
							{#if data.canSafeguard}
								<ToggleRow
									label="Team chat"
									id="hs-team-chat-on"
									name="teamChat"
									bind:checked={chat}
									error={problem('teamChat')}
									hint="Off hides chat everywhere. One tap turns it back off."
								/>
								<ToggleRow
									label="Include under-18s"
									id="hs-chat-minors-on"
									name="chatMinors"
									bind:checked={chatMinors}
									error={problem('chatMinors')}
									hint="Leave off until the church has agreed. While off, young people are in no conversation."
								/>
								<ToggleRow
									label="GIF search"
									id="hs-gif-search-on"
									name="gifSearch"
									bind:checked={gifSearch}
									error={problem('gifSearch')}
									hint="Lets people search Giphy for a GIF in chat. The words they type go to Giphy, and results are locked to the G rating. Needs the Giphy key set on the Worker. The team shelf works either way."
								/>
								<ToggleRow
									label="Direct messages"
									id="hs-chat-direct-on"
									name="chatDirect"
									bind:checked={chatDirect}
									error={problem('chatDirect')}
									hint="Private messages between adults. Leaders cannot read them; a reported message is shown to leaders. Under-18s are never in them."
								/>
								<ToggleRow
									label="Voice rooms"
									id="hs-chat-voice-on"
									name="chatVoice"
									bind:checked={voice}
									error={problem('chatVoice')}
									hint="Adds Join voice to the team rooms, Leaders and each Sunday crew room. Audio only, nothing is recorded. Needs the Realtime keys set on the Worker."
								/>
								<Field
									label="Voice minutes a month"
									id="hs-voice-cap"
									name="voiceMinutesCap"
									inputmode="numeric"
									bind:value={voiceCap}
									error={problem('voiceMinutesCap')}
									hint="Minutes per person in a call, added up. When the month reaches this, voice rests until the 1st. 20000 is far inside the free allowance."
								/>
								<ToggleRow
									label="Rooms that make themselves"
									id="hs-chat-hub-on"
									name="chatHubRooms"
									bind:checked={hubRooms}
									error={problem('chatHubRooms')}
									hint="Adds the hub's own rooms (announcements, help-desk, cover-and-swaps, job rooms, First Sundays...), the Hub's calm lines, slash commands, webhooks and workflows. Each kind of line can be switched off under Chat settings."
								/>
								<ToggleRow
									label="AI helpers"
									id="hs-chat-ai-on"
									name="chatAi"
									bind:checked={ai}
									error={problem('chatAi')}
									hint="Adds @Hub (ask the hub's own guides), Catch me up, guide drafts from a thread, a panic card finder and a brief helper. They run only when a person asks, never in direct messages, and nothing they read or write is kept except a guide draft a leader chooses to save. Needs the Anthropic key set on the Worker and costs a little each time."
								/>
								<Field
									label="AI spend a day (cents)"
									id="hs-ai-cents"
									name="chatAiDailyCents"
									inputmode="numeric"
									bind:value={aiCents}
									error={problem('chatAiDailyCents')}
									hint="The helpers rest until tomorrow once their estimated cost reaches this. 25 is a quarter of a dollar. 0 stops them."
								/>
								<Field
									label="AI requests a person a day"
									id="hs-ai-person"
									name="chatAiPersonLimit"
									inputmode="numeric"
									bind:value={aiPerson}
									error={problem('chatAiPersonLimit')}
									hint="Each person may ask this many times a day, across all the helpers."
								/>
							{:else}
								<ToggleRow
									label="Team chat"
									id="hs-team-chat-on"
									checked={chat}
									disabled
									hint="Only a leader can change this one."
								/>
								<ToggleRow
									label="Include under-18s"
									id="hs-chat-minors-on"
									checked={chatMinors}
									disabled
									hint="Only a leader can change this one."
								/>
								<ToggleRow
									label="GIF search"
									id="hs-gif-search-on"
									checked={gifSearch}
									disabled
									hint="Only a leader can change this one."
								/>
								<ToggleRow
									label="Direct messages"
									id="hs-chat-direct-on"
									checked={chatDirect}
									disabled
									hint="Only a leader can change this one."
								/>
								<ToggleRow
									label="Voice rooms"
									id="hs-chat-voice-on"
									checked={voice}
									disabled
									hint="Only a leader can change this one."
								/>
								<ToggleRow
									label="AI helpers"
									id="hs-chat-ai-on"
									checked={ai}
									disabled
									hint="Only a leader can change this one."
								/>
							{/if}
						</SettingsGroup>
					{:else if sec.id === 'teams'}
						<div class="stack" style="gap: var(--s-6)">
							<SettingsGroup
								id="hs-youth"
								title="Youth account"
								help="Turn on only after church leadership has approved the youth Instagram and TikTok account. Off hides every youth option."
								sem="booth-checks"
								state={youth ? 'On' : 'Off'}
								tone={youth ? 'ok' : 'neutral'}
								pad="body"
							>
								{#if data.canSafeguard}
									<ToggleRow
										label="Youth account"
										id="hs-youth-on"
										name="youthAccount"
										bind:checked={youth}
										error={problem('youthAccount')}
										hint="Shows the Youth board on the social desk and the youth roles on the Roles screen."
									/>
								{:else}
									<ToggleRow
										label="Youth account"
										id="hs-youth-on"
										checked={youth}
										disabled
										hint="Only a leader can change this one."
									/>
								{/if}
							</SettingsGroup>
							<SettingsGroup
								id="hs-team-focus"
								title="Team focus"
								help="Each person sees their own teams first: the sidebar, the phone bar and the home. Pages they may open stay under More, Other teams. Check people with What this person sees on the Roles screen before turning it on."
								sem="booth-checks"
								state={focus ? 'On' : 'Off'}
								tone={focus ? 'ok' : 'neutral'}
								pad="body"
							>
								{#if data.canSafeguard}
									<ToggleRow
										label="Team focus"
										id="hs-team-focus-on"
										name="teamFocus"
										bind:checked={focus}
										error={problem('teamFocus')}
										hint="Off shows everyone the hub as it is today. One tap turns it back off."
									/>
								{:else}
									<ToggleRow
										label="Team focus"
										id="hs-team-focus-on"
										checked={focus}
										disabled
										hint="Only a leader can change this one."
									/>
								{/if}
							</SettingsGroup>
							<SettingsGroup
								id="hs-cover-cascade"
								title="Ask in turn"
								help="Adds Ask in turn beside Ask on an open job: the hub asks the people who could cover one at a time, moving on after a no or when their time runs out. Asks show in the hub only. Nobody is emailed."
								sem="booth-checks"
								state={cascade ? 'On' : 'Off'}
								tone={cascade ? 'ok' : 'neutral'}
								pad="body"
							>
								{#if !data.canCascade}
									<ToggleRow
										label="Ask in turn"
										id="hs-cover-cascade-on"
										checked={cascade}
										disabled
										hint="Only a leader can change this one."
									/>
									<Hidden
										fields={{
											...(cascade ? { coverCascade: 'on' } : {}),
											coverCascadeHours: cascadeHours
										}}
									/>
								{:else}
									<ToggleRow
										label="Ask in turn"
										id="hs-cover-cascade-on"
										name="coverCascade"
										bind:checked={cascade}
										error={problem('coverCascade')}
										hint="Off stops any that are running; their open ask runs out as usual."
									/>
									<Field
										label="Hours each person gets"
										id="hs-cover-cascade-hours"
										name="coverCascadeHours"
										inputmode="numeric"
										bind:value={cascadeHours}
										error={problem('coverCascadeHours')}
										hint="1 to 48. Under 4 days to the Sunday it drops to 6 hours, under 2 days to 2. Nobody is asked between 9pm and 8am."
									/>
								{/if}
							</SettingsGroup>
						</div>
					{:else}
						<SettingsGroup
							id="hs-marks"
							title="Checked at the booth"
							help={'Tick one once a leader has checked its words against the real booth. The "Being checked" label goes away.'}
							sem="booth-checks"
							state={`${checkedCount} of ${checkedTotal} checked`}
							tone={checkedCount === checkedTotal ? 'ok' : 'neutral'}
							pad="body"
						>
							<div class="stack">
								<ToggleRow
									label="Sound desk trainer"
									id="hs-desk"
									name="checked_desk"
									bind:checked={desk}
									hint="The desk's controls and what they do."
								/>
								<ToggleRow
									label="Slides trainer"
									id="hs-slides"
									name="checked_slides"
									bind:checked={slides}
									hint="The slides screen and the steps for a Sunday."
								/>
								<ToggleRow
									label="Stream trainer"
									id="hs-stream"
									name="checked_stream"
									bind:checked={stream}
									hint="The stream screen and what to watch for."
								/>
								<ToggleRow
									label="The usual order of service"
									id="hs-order"
									name="checked_order"
									bind:checked={order}
									hint="How each service usually runs, with what each job does."
								/>
								{#each PANELS as p (p.id)}
									<ToggleRow
										label="{p.name} trainer"
										id="hs-panel-{p.id}"
										name="checked_{panelCheckedKey(p.id)}"
										bind:checked={panels[panelCheckedKey(p.id)]}
										hint="The panel's controls and what each one does."
									/>
								{/each}
							</div>
						</SettingsGroup>
					{/if}
				{/snippet}
			</SectionIndex>

			<SaveSheet
				bind:open={saveOpen}
				bind:note
				{submitting}
				error={problem('note')}
				id="hs-note"
				submitLabel="Save"
				kind="settings"
			/>
		</form>

		<HistoryTable revisions={data.revisions} words={actionWords} {submit} busy={submitting} />
	</EditorFrame>
</ContentEditor>
