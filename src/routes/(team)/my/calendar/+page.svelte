<script lang="ts">
	// Your calendar: subscribe once and your Sundays stay in your calendar app, updated from the
	// rota. Reset the link if you shared it by mistake (it asks first: the old link stops working).
	// Below 1024px the two buttons dock by the thumb and the app steps open in a sheet.
	import { enhance } from '$app/forms';
	import {
		Button,
		Card,
		ConfirmSheet,
		EmptyState,
		ListRow,
		PageHeader,
		Sheet
	} from '#lib/components/ui/index.js';
	import CalendarPreview from '#lib/components/team/CalendarPreview.svelte';
	import CalendarSubscribe from '#lib/components/team/CalendarSubscribe.svelte';
	import StepHeading from '#lib/components/team/StepHeading.svelte';
	import SharePanel from '#lib/components/SharePanel.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let steps = $state(false);
	let asking = $state(false);
	let resetForm = $state<HTMLFormElement>();
	// One card an app from 1024px; the same words in a sheet on a phone.
	const APPS = [
		{ name: 'iPhone or iPad', steps: 'Tap Subscribe in your calendar, then Subscribe.' },
		{
			name: 'Google Calendar',
			steps:
				'Copy link, then on a computer open Google Calendar, Other calendars, From URL, and paste it.'
		},
		{ name: 'Outlook', steps: 'Copy link, then Add calendar, Subscribe from web, and paste it.' }
	];
</script>

<svelte:head><title>Your calendar · Crestview Media &amp; Worship</title></svelte:head>

{#snippet appSteps()}
	<ul class="stack">
		{#each APPS as app (app.name)}
			<li><strong>{app.name}:</strong> {app.steps}</li>
		{/each}
	</ul>
{/snippet}

<div class="page-wrap page-col">
	<PageHeader
		title="Your calendar"
		lede="Your Sundays in the calendar you already use: your job, the service, when to arrive."
		back={{ href: '/my', label: 'My Sundays' }}
	/>

	{#if data.links}
		<div class="dash">
			<Card class="s-7 m-12" title="Subscribe" sem="dates">
				<div class="stack">
					<CalendarSubscribe links={data.links} manage={false} copy={false} docked />
					<CalendarPreview next={data.next} />
				</div>
			</Card>
			<Card class="s-5 m-12" title="Your link" sem="dates">
				<div class="stack">
					<SharePanel
						url={data.links.https}
						qrUrl={data.links.webcal}
						name="your calendar"
						secret
						copyDocked
					>
						<form method="POST" action="?/reset" use:enhance bind:this={resetForm}>
							<Button variant="quiet" icon="close" onclick={() => (asking = true)}>
								Reset the link
							</Button>
						</form>
					</SharePanel>
					<p class="fine">
						Shared it by mistake? Reset it: the old one stops working and you subscribe again with
						the new one.
					</p>
					{#if form?.reset}<p role="status">Done. The old link no longer works.</p>{/if}
				</div>
			</Card>
			{#each APPS as app, i (app.name)}
				<Card class="s-4 m-4 from-wide" pad="md">
					<div class="stack-sm">
						<StepHeading n={i + 1}>{app.name}</StepHeading>
						<p class="fine">{app.steps}</p>
					</div>
				</Card>
			{/each}
			<ul class="ui-list below-wide">
				<ListRow title="How to add it in other apps" onclick={() => (steps = true)} />
			</ul>
		</div>
		<Sheet bind:open={steps} title="In each app" closeLabel="Close">
			{@render appSteps()}
		</Sheet>
		<ConfirmSheet
			bind:open={asking}
			title="Reset your calendar link?"
			body="The old link stops working. You subscribe again with the new one."
			confirmLabel="Reset the link"
			cancelLabel="Keep it"
			onconfirm={() => {
				asking = false;
				resetForm?.requestSubmit();
			}}
		/>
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
