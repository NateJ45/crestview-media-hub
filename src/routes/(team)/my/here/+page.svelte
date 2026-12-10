<script lang="ts">
	// What the booth QR code opens: the same "I'm here" tap as the next-shift card, as the page's
	// one job. Opening this page records nothing (the check-in is a signed-in tap, never a GET).
	// On a phone the tap is the docked bar; after it the checked-in line takes the bar's place and
	// the checklist is one tap away (DESIGN.md "I'm here").
	import { onMount } from 'svelte';
	import { ActionBar, Card, EmptyState, PageHeader } from '#lib/components/ui/index.js';
	import HereButton from '#lib/components/team/HereButton.svelte';
	import HereLater from '#lib/components/team/HereLater.svelte';
	import HereNext from '#lib/components/team/HereNext.svelte';
	import HereStation from '#lib/components/team/HereStation.svelte';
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
</script>

<svelte:head><title>I'm here · Crestview Media &amp; Worship</title></svelte:head>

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
				{#if data.later}<HereLater next={data.later} />{/if}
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
					<HereStation first={data.first} jobs={data.jobs} />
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
					<HereNext ready={data.ready} />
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
