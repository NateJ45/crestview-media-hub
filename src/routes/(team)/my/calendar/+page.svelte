<script lang="ts">
	// Your calendar: subscribe once and your Sundays stay in your calendar app, updated from the
	// rota. Reset the link if you shared it by mistake.
	import { enhance } from '$app/forms';
	import { Button, Card, EmptyState, PageHeader } from '#lib/components/ui/index.js';
	import CalendarSubscribe from '#lib/components/team/CalendarSubscribe.svelte';
	import SharePanel from '#lib/components/SharePanel.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Your calendar · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Your calendar"
		lede="Your Sundays in the calendar you already use: your job, the service, when to arrive."
		back={{ href: '/my', label: 'My Sundays' }}
	/>

	{#if data.links}
		<div class="dash">
			<div class="p-6 stack">
				<Card title="Subscribe">
					<CalendarSubscribe links={data.links} manage={false} copy={false} />
				</Card>
				<Card title="In each app">
					<ul class="stack">
						<li>
							<strong>iPhone or iPad:</strong> tap Subscribe in your calendar, then Subscribe.
						</li>
						<li>
							<strong>Google Calendar:</strong> Copy link, then on a computer open Google Calendar, Other
							calendars, From URL, and paste it.
						</li>
						<li><strong>Outlook:</strong> Copy link, then Add calendar, Subscribe from web.</li>
					</ul>
				</Card>
			</div>
			<Card class="p-6" title="Your link">
				<SharePanel url={data.links.https} qrUrl={data.links.webcal} name="your calendar" secret>
					<form method="POST" action="?/reset" use:enhance>
						<Button type="submit" variant="quiet" icon="close">Reset the link</Button>
					</form>
				</SharePanel>
				<p>
					If you shared it by mistake, reset it: the old one stops working and you subscribe again
					with the new one.
				</p>
				{#if form?.reset}<p role="status">Done. The old link no longer works.</p>{/if}
			</Card>
		</div>
	{:else}
		<Card>
			<EmptyState title="Calendar subscription is not switched on yet" icon="calendar">
				<p>Until then, add one Sunday at a time: a file your calendar app opens.</p>
				{#snippet action()}
					{#if data.nextId}
						<Button
							href="/my/calendar.ics?id={encodeURIComponent(data.nextId)}"
							download
							icon="calendar"
						>
							Add my next Sunday to my calendar
						</Button>
					{:else}
						<Button variant="secondary" href="/my">Back to My Sundays</Button>
					{/if}
				{/snippet}
			</EmptyState>
		</Card>
	{/if}
</div>
