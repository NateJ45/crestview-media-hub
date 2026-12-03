<script lang="ts">
	// Settings: two balanced columns of `SettingsGroup` panels from 1024px (DESIGN.md "Settings groups and rows"): this
	// phone, how the hub looks, your calendar, Get set up, notifications, devices and tours. Appearance and text size are the same controls as the
	// account menu and the phone "More" sheet, so they agree everywhere.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import ThemeChoice from '#lib/components/ThemeChoice.svelte';
	import TextSizeChoice from '#lib/components/TextSizeChoice.svelte';
	import CalendarSubscribe from '#lib/components/team/CalendarSubscribe.svelte';
	import NotificationSettings from '#lib/components/notices/NotificationSettings.svelte';
	import PhoneCard from '#lib/components/pwa/PhoneCard.svelte';
	import ToursCard from '#lib/components/tours/ToursCard.svelte';
	import { Badge, Button, ListRow, PageHeader } from '#lib/components/ui/index.js';
	import SettingsGroup from '#lib/components/ui/SettingsGroup.svelte';
	import SettingRow from '#lib/components/ui/SettingRow.svelte';
	import Segmented from '#lib/components/ui/Segmented.svelte';
	import { page } from '$app/state';
	import { tourStore } from '#lib/tours/store.svelte.js';
	import type { TourState } from '#lib/tours/types.js';
	import { fmtAgo } from '../../../(admin)/admin/format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let signingOut = $state(false);
	let resetting = $state(false);

	const others = $derived(data.devices.filter((d) => !d.current));
	// "Show everything": only while the hub setting teamFocus is on (layout data `focus`).
	const focus = $derived(data.focus);
	let menu = $state('');
	$effect(() => {
		menu = focus?.showEverything ? 'everything' : 'teams';
	});
	let menuForm = $state<HTMLFormElement>();
	// The state chip on each group's heading, so the page reads at a glance.
	const toursOff = $derived(
		tourStore.off ?? (page.data.tours as TourState | undefined)?.off ?? false
	);
	const pushCount = $derived(data.pushDevices.length);
	const phoneState = $derived(
		!data.push.on
			? 'Alerts not switched on'
			: pushCount
				? `Alerts on, ${pushCount === 1 ? '1 device' : `${pushCount} devices`}`
				: 'Alerts off'
	);
	const seen = (iso: string) => (iso ? `Last used ${fmtAgo(iso).toLowerCase()}` : '');
</script>

<svelte:head><title>Settings · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Settings"
		lede="How the hub looks, your calendar, notices and where you are signed in."
		back={{ href: '/my', label: 'My Sundays' }}
	/>

	<!-- Two balanced columns from 52rem: this phone, how it looks, the calendar and Get set up on
	     the left; notifications, devices and tours on the right. On a phone the columns dissolve
	     (display: contents) and the groups take the phone order below, so Notifications comes
	     right after How the hub looks. One quiet panel per topic, a row per setting. -->
	<div class="split-wrap">
		<div class="split">
			<div class="col">
				<SettingsGroup
					id="phone"
					title="This phone"
					sem="this-phone"
					state={phoneState}
					tone={data.push.on && pushCount ? 'ok' : 'neutral'}
					pad="body"
				>
					<PhoneCard push={data.push} devices={data.pushDevices} shared={data.shared} />
				</SettingsGroup>

				<SettingsGroup id="look" title="How the hub looks" sem="appearance">
					<SettingRow label="Appearance" hint="Match your device, or choose light or dark.">
						<ThemeChoice hideLabel />
					</SettingRow>
					<SettingRow
						label="Text size"
						hint="Compact fits more on a big screen. Large makes text and buttons bigger."
					>
						<TextSizeChoice hideLabel />
					</SettingRow>
				</SettingsGroup>

				{#if focus}
					<SettingsGroup
						id="menu-focus"
						title="What the menu shows"
						sem="menu-focus"
						state={focus.showEverything ? 'Everything' : 'Your teams first'}
						tone="neutral"
					>
						<SettingRow
							label="Show everything"
							hint="Your teams lead the menu. Pages for other teams wait under Other teams, never gone."
						>
							<form
								method="POST"
								action="?/navFocus"
								bind:this={menuForm}
								use:busyEnhance={{ toast: true, reset: false }}
							>
								<Segmented
									name="menu"
									legend="What the menu shows"
									options={[
										{ value: 'teams', label: 'My teams' },
										{ value: 'everything', label: 'Everything' }
									]}
									bind:value={menu}
									onchange={() => menuForm?.requestSubmit()}
								/>
							</form>
						</SettingRow>
					</SettingsGroup>
				{/if}

				<SettingsGroup
					id="calendar"
					title="Your calendar"
					sem="calendar"
					state={data.links ? undefined : 'Not switched on'}
					pad="body"
				>
					{#snippet action()}
						{#if data.links}<a href="/my/calendar">Help and reset</a>{/if}
					{/snippet}
					{#if data.links}
						<CalendarSubscribe links={data.links} manage={false} />
					{:else}
						<p style="margin: 0">
							Not switched on yet. Use "Add this Sunday to my calendar" on My Sundays for now.
						</p>
					{/if}
				</SettingsGroup>

				<SettingsGroup
					id="get-set-up"
					title="Get set up"
					sem="get-set-up"
					state={data.setupShowing ? 'On My Sundays' : 'Hidden'}
					tone={data.setupShowing ? 'info' : 'neutral'}
				>
					<SettingRow
						label="First steps"
						hint={data.setupShowing
							? 'The Get set up card is on My Sundays now.'
							: 'Put the first steps back on My Sundays, none of them ticked yet.'}
					>
						{#if !data.setupShowing}
							<form
								method="POST"
								action="?/resetSetup"
								use:busyEnhance={{ busy: (b) => (resetting = b), toast: true }}
							>
								<Button type="submit" variant="secondary" busy={resetting}>
									Show Get set up again
								</Button>
							</form>
						{/if}
					</SettingRow>
				</SettingsGroup>
			</div>
			<div class="col">
				<SettingsGroup
					id="notifications"
					title="Notifications"
					sem="notices"
					help="How you hear about each kind of notice."
					state={data.push.on ? 'Hub and phone' : 'In the hub for now'}
					tone="info"
					pad="body"
				>
					<NotificationSettings prefs={data.notices} pushOn={data.push.on} />
				</SettingsGroup>

				<SettingsGroup
					id="devices"
					title="Signed in on"
					sem="devices"
					state={data.devices.length > 1 ? `${data.devices.length} devices` : '1 device'}
				>
					<ul class="ui-list">
						{#each data.devices.length ? data.devices : [null] as d (d?.id ?? 'this')}
							<ListRow
								title={!d || (d.current && d.name === 'A browser') ? 'This device' : d.name}
								meta={!d || d.current ? 'You are using it now' : seen(d.lastSeen)}
							>
								{#snippet trailing()}
									{#if !d || d.current}<Badge tone="info">This device</Badge>{/if}
								{/snippet}
							</ListRow>
						{/each}
					</ul>
					{#if others.length}
						<SettingRow
							label={others.length === 1
								? 'The other device'
								: `The other ${others.length} devices`}
							hint="Signs them out. You stay signed in here."
						>
							<form
								method="POST"
								action="?/signOutOthers"
								use:busyEnhance={{ busy: (b) => (signingOut = b), toast: true }}
							>
								<Button type="submit" variant="secondary" busy={signingOut}>
									Sign out {others.length === 1 ? 'the other device' : `the other ${others.length}`}
								</Button>
							</form>
						</SettingRow>
					{/if}
				</SettingsGroup>

				<SettingsGroup
					id="tours-group"
					title="Tours and tips"
					sem="tours"
					state={toursOff ? 'Turned off' : 'Showing'}
					tone={toursOff ? 'neutral' : 'info'}
					pad="body"
				>
					<ToursCard />
				</SettingsGroup>
			</div>
		</div>
	</div>
</div>

<style>
	/* Each column is a stack; the groups carry their phone order (the gaps match the stack). */
	.col {
		display: flex;
		flex-direction: column;
		gap: var(--s-6);
		min-width: 0;
	}
	/* Below the split: one column, the phone order of the brief (This phone, How the hub looks,
	   What the menu shows, Notifications, Your calendar, Get set up, Signed in on, Tours). */
	@container split (max-width: 51.999rem) {
		.split-wrap :global(.split) {
			row-gap: var(--s-6);
		}
		.col {
			display: contents;
		}
	}
	.col > :global(#phone) {
		order: 1;
	}
	.col > :global(#look) {
		order: 2;
	}
	.col > :global(#menu-focus) {
		order: 3;
	}
	.col > :global(#notifications) {
		order: 4;
	}
	.col > :global(#calendar) {
		order: 5;
	}
	.col > :global(#get-set-up) {
		order: 6;
	}
	.col > :global(#devices) {
		order: 7;
	}
	.col > :global(#tours-group) {
		order: 8;
	}
</style>
