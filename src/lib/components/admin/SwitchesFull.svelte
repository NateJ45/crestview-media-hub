<script lang="ts">
	// Switches: the hub's own switches as one settings page (DESIGN.md "Admin, edit and settings
	// pages", template 1). A section list on the left follows the scroll; every group is on the
	// page at once: phone notices, emails and forms, search, the booth, then the set-up guides
	// for admins. A switch that can be changed here is a real control; one that is set on the
	// server or in the Sheet says where it stands and links to its steps. Rows that reach beyond
	// the hub (phones, email, an outside service, the Sheet) carry a marked tag.
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import {
		Button,
		SettingRow,
		SettingsGroup,
		SettingsPage,
		SetupSteps
	} from '#lib/components/ui/index.js';
	import type { SettingsSection } from '#lib/components/ui/SettingsPage.svelte';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import PushAdminCard from '#lib/components/pwa/PushAdminCard.svelte';
	import SearchSetup from '#lib/components/search/SearchSetup.svelte';
	import { consequenceFor, SWITCH_WORDS } from '#lib/switch-words.js';
	import { fmtAgo } from '../../../routes/(admin)/admin/format.js';
	import WorshipSwitches from './WorshipSwitches.svelte';
	import ShowMenu from '../switches/ShowMenu.svelte';
	import type { SwitchesFullData } from '../switches/types.js';

	// The page's data for a person who may use the search and phone switches (the load returns
	// only `worship` to one who may use just the worship rows, and the page does not draw this).
	let {
		data,
		form
	}: {
		data: SwitchesFullData;
		form: ({ message?: string } & Record<string, unknown>) | null | undefined;
	} = $props();

	// Chat, teams and cover are switched in Hub settings, so this page says where to find them.
	const hubSettings = $derived(can(page.data.myRoles, 'settings.edit'));

	const cardOpen = (id: string) => data.cards.some((c) => c.id === id);

	const pushOn = $derived(data.push.keys && data.push.mode !== 'off');
	const aiOn = $derived(data.search.ai.filter((a) => a.on).length + (data.search.voice ? 1 : 0));
	const sheetOn = $derived((data.formsInApp ? 1 : 0) + (data.emailsTried ? 1 : 0));
	const total = $derived(1 + 2 + data.search.ai.length + 1 + 1);
	const onCount = $derived((pushOn ? 1 : 0) + sheetOn + aiOn + (data.arrivals ? 1 : 0));

	const sections = $derived.by<SettingsSection[]>(() => {
		const list: SettingsSection[] = [
			{
				id: 'phones',
				label: 'Phone notices',
				summary: !data.push.keys
					? 'Not set up'
					: data.push.mode === 'on'
						? 'On'
						: data.push.mode === 'test'
							? 'Testing'
							: 'Off'
			},
			{ id: 'sheet', label: 'Emails and forms', summary: `${sheetOn} of 2 on` },
			{ id: 'search', label: 'Search', summary: `${aiOn} of ${data.search.ai.length + 1} on` },
			{ id: 'booth', label: 'Booth', summary: data.arrivals ? 'On' : 'Off' }
		];
		if (data.worship) list.push({ id: 'worship', label: 'Worship orders' });
		if (hubSettings)
			list.push({ id: 'more', label: 'Chat and teams', summary: 'Links and checks' });
		if (data.cards.length)
			list.push({
				id: 'steps',
				label: 'Set-up guides',
				summary: String(data.cards.length)
			});
		return list;
	});
</script>

<ContentHeader status="{onCount} of {total} on. Changes apply to the whole hub.">
	{#snippet primary()}<ShowMenu view="switches" views={data.views} />{/snippet}
</ContentHeader>

<SettingsPage {sections} label="On this page" tour="switches-groups">
	<div data-tour="switches-summary">
		<PushAdminCard
			push={data.push}
			stepsHref={cardOpen('setup-push') ? '#ss-setup-push' : undefined}
		/>
	</div>

	<SettingsGroup
		id="sheet"
		title="Emails and forms"
		help="These two are set when the hub is set up, not on this page. This is how they stand today."
		state="{sheetOn} of 2 on"
	>
		<SettingRow
			label="Short emails"
			tag={SWITCH_WORDS.emails.tag}
			reach
			hint="The weekly schedule emails in their short form, with one-tap links."
			consequence={consequenceFor('emails', data.emailsTried)}
			state={data.emailsTried ? 'Being tried' : 'Off'}
			stateTone={data.emailsTried ? 'wait' : 'off'}
		>
			<Button variant="secondary" size="sm" href="/admin/emails">Preview the emails</Button>
		</SettingRow>
		<SettingRow
			label="Forms in the hub"
			tag={SWITCH_WORDS.forms.tag}
			reach
			hint="Check-in, training and problem forms filled in inside the hub."
			consequence={consequenceFor('forms', data.formsInApp)}
			state={data.formsInApp ? 'On' : 'Off'}
			stateTone={data.formsInApp ? 'on' : 'off'}
		>
			<!-- The form answers 404 while it is off: no button to a missing page. -->
			{#if data.formsInApp}
				<Button variant="secondary" size="sm" href="/my/check-in">Open the form</Button>
			{/if}
		</SettingRow>
	</SettingsGroup>

	<SearchSetup
		units={data.search.units}
		built={data.search.builtAt ? fmtAgo(data.search.builtAt, Date.now()).toLowerCase() : ''}
		ai={data.search.ai}
		voice={data.search.voice}
		canReindex={data.search.canReindex}
		canSwitch={data.search.canSwitch}
		message={form?.message ?? null}
	/>

	<SettingsGroup
		id="booth"
		title="Booth"
		help="What the booth PC and the people standing at it can use."
		state={data.arrivals ? 'On' : 'Off'}
	>
		<SettingRow
			label="I'm here at the booth"
			tag={SWITCH_WORDS.here.tag}
			hint="A button people tap when they arrive, so leaders can see who is in."
			consequence={consequenceFor('here', data.arrivals)}
			state={data.arrivals ? 'On' : 'Off'}
			stateTone={data.arrivals ? 'on' : 'off'}
		>
			{#if data.arrivals}
				<Button variant="secondary" size="sm" icon="print" href="/admin/setup/booth-code">
					Print the code
				</Button>
			{/if}
		</SettingRow>
		{#if data.booth}
			<SettingRow
				href="/admin/switches?show=booth"
				label="OBS, ProPresenter and the desk"
				hint="Read only, through the bridge on the booth PC. Each link is off until switched on."
			/>
		{/if}
	</SettingsGroup>

	{#if data.worship}<WorshipSwitches worship={data.worship} {form} />{/if}

	{#if hubSettings}
		<SettingsGroup
			id="more"
			title="Chat and teams"
			help="These switches are in Links and checks, and are saved there."
		>
			<SettingRow
				href="/admin/switches?show=links"
				label="Links and checks"
				hint="Team chat, voice and AI helpers, the Youth account, team focus and asking for cover in turn."
			/>
		</SettingsGroup>
	{/if}

	{#if data.cards.length}
		<SettingsGroup
			id="steps"
			title="Set-up guides"
			help="The steps for the switches that are turned on outside this page. Put a guide away when it is done."
			pad="bare"
		>
			{#each data.cards as c (c.id)}
				<SetupSteps
					id={c.id}
					title={c.title}
					lede={c.lede}
					steps={c.steps}
					dismissAction="/admin/switches?/setupAway"
				/>
			{/each}
		</SettingsGroup>
	{/if}
</SettingsPage>
