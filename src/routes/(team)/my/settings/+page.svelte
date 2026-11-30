<script lang="ts">
	// Settings (Form template, narrow): how the hub looks, your calendar, the devices you are
	// signed in on, and Get set up. Appearance and text size are the same controls as the
	// account menu and the phone "More" sheet, so they agree everywhere.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import ThemeChoice from '#lib/components/ThemeChoice.svelte';
	import TextSizeChoice from '#lib/components/TextSizeChoice.svelte';
	import CalendarSubscribe from '#lib/components/team/CalendarSubscribe.svelte';
	import NotificationSettings from '#lib/components/notices/NotificationSettings.svelte';
	import PhoneCard from '#lib/components/pwa/PhoneCard.svelte';
	import ToursCard from '#lib/components/tours/ToursCard.svelte';
	import { Badge, Button, Card, ListRow, PageHeader } from '#lib/components/ui/index.js';
	import { fmtAgo } from '../../../(admin)/admin/format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let signingOut = $state(false);
	let resetting = $state(false);

	const others = $derived(data.devices.filter((d) => !d.current));
	const seen = (iso: string) => (iso ? `Last used ${fmtAgo(iso).toLowerCase()}` : '');
</script>

<svelte:head><title>Settings · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Settings"
		lede="How the hub looks for you, your calendar and where you are signed in."
		back={{ href: '/my', label: 'My Sundays' }}
	/>

	<!-- Two columns from 1100px so the page fills its width: how it looks, the calendar and Get set up
	     on the left; notifications and devices on the right. One column on a phone, same order. -->
	<div class="cols-2">
		<div class="stack">
			<div id="phone">
				<PhoneCard push={data.push} devices={data.pushDevices} shared={data.shared} />
			</div>

			<Card sem="appearance" title="How the hub looks">
				<div class="stack">
					<ThemeChoice />
					<TextSizeChoice />
				</div>
			</Card>

			<Card
				sem="calendar"
				title="Your calendar"
				link={data.links ? { href: '/my/calendar', label: 'Help and reset' } : undefined}
			>
				{#if data.links}
					<CalendarSubscribe links={data.links} manage={false} />
				{:else}
					<p>
						Calendar subscription is not switched on yet. Until then, use "Add this Sunday to my
						calendar" on My Sundays.
					</p>
				{/if}
			</Card>

			<ToursCard />

			<Card sem="get-set-up" title="Get set up">
				{#if data.setupShowing}
					<p>The Get set up card is on My Sundays now.</p>
				{:else}
					<p>Put the first steps back on My Sundays, none of them ticked yet.</p>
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
			</Card>
		</div>
		<div class="stack">
			<div id="notifications">
				<Card sem="news" title="Notifications">
					<NotificationSettings prefs={data.notices} pushOn={data.push.on} />
				</Card>
			</div>

			<Card sem="devices" title="Signed in on" pad="flush">
				{#if data.devices.length}
					<ul class="ui-list">
						{#each data.devices as d (d.id)}
							<ListRow
								title={d.current && d.name === 'A browser' ? 'This device' : d.name}
								meta={d.current ? 'You are using it now' : seen(d.lastSeen)}
							>
								{#snippet trailing()}
									{#if d.current}<Badge tone="info">This device</Badge>{/if}
								{/snippet}
							</ListRow>
						{/each}
					</ul>
				{:else}
					<ul class="ui-list"><ListRow title="This device" meta="You are using it now" /></ul>
				{/if}
				{#if others.length}
					<form
						method="POST"
						action="?/signOutOthers"
						style="padding: var(--s-3) var(--card-pad) var(--card-pad)"
						use:busyEnhance={{ busy: (b) => (signingOut = b), toast: true }}
					>
						<Button type="submit" variant="secondary" busy={signingOut}>
							Sign out {others.length === 1 ? 'the other device' : `the other ${others.length}`}
						</Button>
					</form>
				{/if}
			</Card>
		</div>
	</div>
</div>
