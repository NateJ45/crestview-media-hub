<script lang="ts">
	// The Roster tab as a table: who, status, how to reach them, what they like. Contact details
	// show here only (rota.read). Phone numbers stay in the Sheet.
	import {
		Badge,
		DataTable,
		EmptyState,
		Field,
		Segmented,
		Toolbar
	} from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import AdminHeader from '../AdminHeader.svelte';
	import { plural } from '#lib/format.js';
	import { fmtDay } from '../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type Person = (typeof data.people)[number];
	const prefLabels: [keyof Person['prefs'], string][] = [
		['fav', 'Likes'],
		['never', 'Never'],
		['notRunning', 'Not running'],
		['with', 'Pair with'],
		['notWith', 'Not with']
	];

	let show = $state('all');
	let q = $state('');
	const onRota = $derived(data.people.filter((p) => p.status === 'On rota'));
	const list = $derived(
		data.people.filter((p) => {
			if (show === 'on' && p.status !== 'On rota') return false;
			if (show === 'off' && p.status === 'On rota') return false;
			const needle = q.trim().toLowerCase();
			return !needle || `${p.rota} ${p.full}`.toLowerCase().includes(needle);
		})
	);
	const notes = (p: Person) =>
		prefLabels.filter(([k]) => p.prefs[k]).map(([k, label]) => `${label}: ${p.prefs[k]}`);

	// A phone row: the person (name and full name), their status chip, then one quiet line of
	// how to reach them, services and how often; preferences only when there are some.
	const columns: Column<Person>[] = [
		{
			key: 'rota',
			label: 'Person',
			type: 'person',
			sub: (p) => p.full,
			role: 'primary',
			minWidth: '13rem'
		},
		{ key: 'status', label: 'Status', type: 'custom', role: 'status' },
		{
			key: 'best',
			label: 'Best way to reach',
			type: 'custom',
			role: 'secondary',
			phoneHide: (p) => !p.best && !p.email
		},
		{ key: 'services', label: 'Services', type: 'text', value: (p) => p.services, role: 'meta' },
		{
			key: 'max',
			label: 'Most a month',
			type: 'number',
			value: (p) => p.maxPerMonth,
			role: 'meta'
		},
		{
			key: 'prefs',
			label: 'Preferences',
			type: 'custom',
			role: 'detail',
			phoneHide: (p) => notes(p).length === 0
		}
	];
</script>

<AdminHeader
	status={data.people.length
		? `${list.length} of ${plural(data.people.length, 'person', 'people')} shown. Phone numbers stay in the Sheet.`
		: 'Phone numbers stay in the Sheet.'}
/>

{#if data.people.length === 0}
	<EmptyState title="The Roster tab is empty in the rota copy" icon="team">
		People added to the Roster tab show up here a few seconds later.
	</EmptyState>
{:else}
	<DataTable
		{columns}
		rows={list}
		rowKey={(p) => p.rota}
		href={(p) => `/admin/people/${encodeURIComponent(p.rota)}`}
		caption="People on the Roster"
	>
		{#snippet toolbar()}
			<Toolbar tour="list-tools" label="Find people">
				{#snippet start()}
					<Segmented
						name="roster-show"
						legend="Who to show"
						bind:value={show}
						options={[
							{ value: 'all', label: `All (${data.people.length})` },
							{ value: 'on', label: `On rota (${onRota.length})` },
							{ value: 'off', label: `Not on rota (${data.people.length - onRota.length})` }
						]}
					/>
				{/snippet}
				{#snippet search()}
					<Field
						id="roster-q"
						label="Find a name"
						hideLabel
						placeholder="Find a name"
						type="search"
						bind:value={q}
					/>
				{/snippet}
			</Toolbar>
		{/snippet}
		{#snippet cell(p, col)}
			{#if col.key === 'status'}
				<Badge tone={p.status === 'On rota' ? 'ok' : 'neutral'} dot>{p.status}</Badge>
				{#if p.until}<span class="until adm-meta">until {fmtDay(p.until)}</span>{/if}
			{:else if col.key === 'best'}
				{p.best}
				{#if p.email}<span class="email"><a href="mailto:{p.email}">{p.email}</a></span>{/if}
			{:else}
				{#each notes(p) as n (n)}<span class="line">{n}</span>{/each}
			{/if}
		{/snippet}
		{#snippet empty()}
			<EmptyState title="Nobody matches that" icon="user">
				Try part of a first name, or show everyone.
			</EmptyState>
		{/snippet}
	</DataTable>
{/if}

<style>
	.until {
		display: block;
		white-space: nowrap;
	}
	.email {
		display: block;
		white-space: nowrap;
	}
	.email a {
		overflow-wrap: normal;
	}
	/* The phone row keeps the way to reach them; the address is on the person's page. */
	@media (max-width: 719px) {
		.email {
			display: none;
		}
	}
	.line {
		display: block;
		font-size: var(--t-sm);
	}
	a {
		overflow-wrap: anywhere;
	}
</style>
