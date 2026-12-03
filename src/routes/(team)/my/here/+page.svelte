<script lang="ts">
	// What the booth QR code opens: the same "I'm here" tap as the next-shift card, as the page's
	// one job. Opening this page records nothing (the check-in is a signed-in tap, never a GET).
	// On a phone the tap is the docked bar; after it the checked-in line takes the bar's place and
	// the checklist is one tap away (DESIGN.md "I'm here").
	import { onMount } from 'svelte';
	import { ActionBar, Card, EmptyState, ListRow, PageHeader } from '#lib/components/ui/index.js';
	import HereButton from '#lib/components/team/HereButton.svelte';
	import { withAmPm } from '#lib/team.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const here = $derived(data.here);
	let now = $state(Date.now());
	let busy = $state(false);
	onMount(() => {
		const t = setInterval(() => (now = Date.now()), 15_000);
		return () => clearInterval(t);
	});
	const checked = $derived(!!here?.checkedInAt);
	const waiting = $derived(!!here && !checked && now < Date.parse(here.opensAt));
	const over = $derived(!!here && !checked && now > Date.parse(here.closesAt));
	const open = $derived(!!here && !checked && !waiting && !over);
	const source = $derived(data.viaQr ? ('qr' as const) : ('button' as const));

	const roles = $derived(
		data.jobs.length === 1
			? data.jobs[0].role
			: data.jobs.map((j) => j.role).join(data.jobs.length === 2 ? ' and ' : ', ')
	);
	const jobLine = (j: (typeof data.jobs)[number]) =>
		[
			`${j.service}${j.time ? ` ${withAmPm(j.time)}` : ''}`,
			j.arrive ? `arrive by ${withAmPm(j.arrive)}` : null,
			j.room
		]
			.filter(Boolean)
			.join(', ');
</script>

<svelte:head><title>I'm here · Crestview Media Team</title></svelte:head>

{#snippet done()}
	<HereButton {here} part="done" />
{/snippet}

<div class="page-wrap page-col narrow">
	<PageHeader
		title="I'm here"
		lede="Tap once when you get to the booth so the leaders know."
		back={{ href: '/my', label: 'My Sundays' }}
	/>
	<div class="measure">
		<Card pad="lg" label="Booth check-in">
			{#if !here}
				<EmptyState title="You're not on today's rota" icon="calendar" kind="nobody">
					There is nothing to check in to. If that looks wrong, tell a leader.
				</EmptyState>
			{:else if waiting}
				<EmptyState title="Check-in opens at {here.opensWords}" icon="clock" kind="nobody">
					Come back when you get to the booth.
				</EmptyState>
			{:else if over}
				<EmptyState title="Today's services are over" icon="check" kind="done">
					Thank you for serving.
				</EmptyState>
			{:else}
				{#if data.jobs.length}
					<div class="station">
						<h2>{data.first}, you're on {roles}</h2>
						<ul>
							{#each data.jobs as j (j.slot)}
								<li>
									{#if data.jobs.length > 1}<strong>{j.role}:</strong>{/if}
									{jobLine(j)}
								</li>
							{/each}
						</ul>
					</div>
				{/if}
				<HereButton
					{here}
					{source}
					variant="primary"
					size="lg"
					formId="here-form"
					phone="hide"
					bind:busy
				/>
				{#if checked}
					<p class="seen">Leaders can see you're here.</p>
					<ul class="next">
						{#if data.ready && data.ready.checklistSteps > 0}
							<ListRow
								title="Open your checklist"
								href="/my/checklist"
								size="dense"
								sem="checklists"
								meta="{data.ready.checklistDone} of {data.ready.checklistSteps} steps ticked"
							/>
						{/if}
						<ListRow title="This Sunday" href="/my/this-sunday" size="dense" sem="this-sunday" />
					</ul>
				{/if}
			{/if}
		</Card>
	</div>
</div>

<ActionBar
	size="xl"
	desktop="hide"
	label="Check in"
	primary={open
		? { label: "I'm here", type: 'submit', form: 'here-form', icon: 'check', busy }
		: undefined}
	status={checked ? done : undefined}
/>

<style>
	.station h2 {
		margin: 0;
		font-size: var(--t-lg);
		line-height: var(--lh-snug);
	}
	.station ul {
		margin: var(--s-1) 0 0;
		padding: 0;
		list-style: none;
		color: var(--ink2);
	}
	.seen {
		margin: var(--s-3) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.next {
		margin: var(--s-2) 0 0;
		padding: 0;
		list-style: none;
	}
</style>
