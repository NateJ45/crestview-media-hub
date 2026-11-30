<script lang="ts">
	// The Roster tab as a table: who, status, how to reach them, what they like. Contact details
	// show here only (rota.read). Phone numbers stay in the Sheet.
	import {
		Avatar,
		Badge,
		DataTable,
		EmptyState,
		Field,
		Segmented,
		Toolbar
	} from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import AdminHeader from '../AdminHeader.svelte';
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

	const columns: Column<Person>[] = [
		{ key: 'rota', label: 'Person', type: 'custom' },
		{ key: 'status', label: 'Status', type: 'custom' },
		{ key: 'best', label: 'Best way to reach', type: 'custom' },
		{ key: 'services', label: 'Services', type: 'text', value: (p) => p.services || 'Not set' },
		{ key: 'max', label: 'Most a month', type: 'text', value: (p) => p.maxPerMonth || 'Not set' },
		{ key: 'prefs', label: 'Preferences', type: 'custom' }
	];
</script>

<AdminHeader status="Phone numbers stay in the Sheet." />

{#if data.people.length === 0}
	<EmptyState title="The Roster tab is empty in the rota copy" icon="team">
		People added to the Roster tab show up here a few seconds later.
	</EmptyState>
{:else}
	<div class="stack">
		<Toolbar tour="list-tools" label="Find people">
			{#snippet start()}
				<Segmented
					name="roster-show"
					legend="Who to show"
					bind:value={show}
					options={[
						{ value: 'all', label: `Everyone (${data.people.length})` },
						{ value: 'on', label: `On rota (${onRota.length})` },
						{ value: 'off', label: `Paused or off (${data.people.length - onRota.length})` }
					]}
				/>
			{/snippet}
			{#snippet search()}
				<Field id="roster-q" label="Find a name" type="search" bind:value={q} />
			{/snippet}
			{#snippet end()}
				<span class="adm-count" role="status">{list.length} shown</span>
			{/snippet}
		</Toolbar>

		<div class="adm-grid">
			<DataTable {columns} rows={list} rowKey={(p) => p.rota} caption="People on the Roster">
				{#snippet cell(p, col)}
					{#if col.key === 'rota'}
						<span class="who">
							<Avatar name={p.rota} />
							<span>
								<a href={`/admin/people/${encodeURIComponent(p.rota)}`}>
									<strong>{p.rota}</strong>
								</a>
								<br /><span class="adm-meta">{p.full}</span>
							</span>
						</span>
					{:else if col.key === 'status'}
						<Badge tone={p.status === 'On rota' ? 'ok' : 'neutral'} dot>{p.status}</Badge>
						{#if p.until}<br /><span class="adm-meta">until {fmtDay(p.until)}</span>{/if}
					{:else if col.key === 'best'}
						{p.best || 'Not set'}
						{#if p.email}<br /><a href="mailto:{p.email}">{p.email}</a>{/if}
					{:else if notes(p).length}
						{#each notes(p) as n (n)}<span class="line">{n}</span>{/each}
					{:else}<span class="adm-meta">None</span>{/if}
				{/snippet}
				{#snippet empty()}
					<EmptyState title="Nobody matches that" icon="user">
						Try part of a first name, or show everyone.
					</EmptyState>
				{/snippet}
			</DataTable>
		</div>
	</div>
{/if}

<style>
	.who {
		display: inline-flex;
		align-items: center;
		gap: var(--s-3);
	}
	.line {
		display: block;
		font-size: var(--t-sm);
	}
	a {
		overflow-wrap: anywhere;
	}
</style>
