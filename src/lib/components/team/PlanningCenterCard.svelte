<script lang="ts">
	// /admin/worship, admins only (worship.planning): the switch for reading Planning Center
	// Services plans into the worship order (server/planning-center.ts), and which service type is
	// which of our services. It says what is read and when before it is switched on. Nothing here
	// fetches: the 5-minute pull does, and the webhook after a plan changes.
	import { enhance } from '$app/forms';
	import Button from '../ui/Button.svelte';
	import Card from '../ui/Card.svelte';
	import Field from '../ui/Field.svelte';
	import Hidden from '../ui/Hidden.svelte';
	import { receivedLabel } from '#lib/worship.js';
	import type { PcoState } from '#lib/server/planning-center.js';

	let { pco }: { pco: PcoState } = $props();

	// svelte-ignore state_referenced_locally
	let traditional = $state(pco.traditional ?? '');
	// svelte-ignore state_referenced_locally
	let contemporary = $state(pco.contemporary ?? '');

	const options = $derived([
		{ value: '', label: 'Work it out from the name' },
		...pco.types.map((t) => ({ value: t.id, label: t.name }))
	]);
	const stateWords = $derived(
		pco.on
			? 'On'
			: pco.wanted
				? 'Switched on, waiting for the token'
				: pco.ready
					? 'Off'
					: 'Off, no token yet'
	);
	const usedFor = $derived(
		pco.types
			.filter((t) => pco.uses[t.id])
			.map((t) => `${t.name} is ${pco.uses[t.id]}`)
			.join(', ')
	);
</script>

<Card class="pco-card" title="Planning Center" level={2} pad="lg">
	<div class="head">
		<span class="state">{stateWords}</span>
		{#if pco.okAt}
			<span class="small">Last read {receivedLabel(pco.okAt)}</span>
		{/if}
		{#if pco.on}
			<span class="small">
				{pco.upcoming.Traditional} Traditional and {pco.upcoming.Contemporary} Contemporary plans coming
			</span>
		{/if}
	</div>
	<p>
		When it is on, the hub reads the coming plans for our two services from Planning Center
		Services: each item's title, length and place in the plan, and nothing about people, notes or
		team schedules. A plan wins over the planner's emailed order for the same Sunday and service;
		the emailed order stays as the fallback and is still on the order page. It reads every 10
		minutes from the hub's own background check, and at once when Planning Center says a plan
		changed, never when someone opens a page. The rota stays in the Sheet.
	</p>
	{#if pco.problem}
		<p class="small" role="status">{pco.problem}</p>
	{/if}
	{#if !pco.ready}
		<p class="small">
			It needs the Planning Center token first (the PCO_APP_ID and PCO_SECRET secrets), which is not
			set up.
		</p>
	{:else if !pco.webhook}
		<p class="small">
			Plan changes arrive within 10 minutes. With the webhook secret set they arrive at once.
		</p>
	{/if}
	<form method="POST" action="?/pco" use:enhance>
		<Hidden fields={{ on: pco.wanted ? '0' : '1' }} />
		<Button type="submit" size="sm" variant={pco.wanted ? 'quiet' : 'secondary'}>
			{pco.wanted ? 'Switch off' : 'Switch on'}
		</Button>
	</form>
	{#if pco.types.length}
		<form class="types" method="POST" action="?/pcoTypes" use:enhance>
			<Field
				id="pco-trad"
				label="Traditional service"
				type="select"
				name="traditional"
				bind:value={traditional}
				{options}
			/>
			<Field
				id="pco-cont"
				label="Contemporary service"
				type="select"
				name="contemporary"
				bind:value={contemporary}
				{options}
			/>
			<Button type="submit" size="sm" variant="secondary">Save</Button>
		</form>
		{#if usedFor}<p class="small">Now: {usedFor}.</p>{/if}
	{/if}
</Card>

<style>
	:global(.pco-card) {
		margin-top: var(--s-4);
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
	}
	.state {
		font-weight: var(--w-semi);
	}
	.small {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	p {
		margin: var(--s-3) 0;
		max-width: 70ch;
	}
	.types {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--s-3);
		margin-top: var(--s-4);
	}
</style>
