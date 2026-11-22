<script lang="ts">
	import { Badge, Card, EmptyState, Table } from '#lib/components/ui/index.js';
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

	let show = $state<'all' | 'on' | 'off'>('all');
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
</script>

<AdminHeader>
	{#snippet meta()}
		<span class="adm-meta">Phone numbers stay in the Sheet.</span>
	{/snippet}
</AdminHeader>

{#if data.people.length === 0}
	<Card>
		<EmptyState title="The Roster tab is empty in the rota copy" icon="team">
			People added to the Roster tab show up here a few seconds later.
		</EmptyState>
	</Card>
{:else}
	<div class="adm-toolbar">
		<div class="adm-toggle" role="group" aria-label="Who to show">
			<button type="button" aria-pressed={show === 'all'} onclick={() => (show = 'all')}>
				Everyone ({data.people.length})
			</button>
			<button type="button" aria-pressed={show === 'on'} onclick={() => (show = 'on')}>
				On rota ({onRota.length})
			</button>
			<button type="button" aria-pressed={show === 'off'} onclick={() => (show = 'off')}>
				Paused or off ({data.people.length - onRota.length})
			</button>
		</div>
		<input
			class="input adm-search"
			type="search"
			placeholder="Find a name"
			aria-label="Find a name"
			bind:value={q}
		/>
		<span class="adm-count" role="status">{list.length} shown</span>
	</div>

	{#if list.length === 0}
		<Card>
			<EmptyState title="Nobody matches that" icon="user">
				Try part of a first name, or show everyone.
			</EmptyState>
		</Card>
	{:else}
		<Table caption="People on the Roster" captionHidden stack>
			<thead>
				<tr>
					<th scope="col">Person</th>
					<th scope="col">Status</th>
					<th scope="col">Best way to reach</th>
					<th scope="col">Services</th>
					<th scope="col">Most a month</th>
					<th scope="col">Preferences</th>
				</tr>
			</thead>
			<tbody>
				{#each list as p (p.rota)}
					<tr>
						<td>
							<span class="who">
								<span
									class="adm-avatar ring"
									style:--pc={p.colour || 'var(--ln2)'}
									aria-hidden="true"
								>
									{p.rota.slice(0, 1)}
								</span>
								<span class="names">
									<a class="person" href={`/admin/people/${encodeURIComponent(p.rota)}`}>
										<strong>{p.rota}</strong>
									</a>
									<span class="adm-meta">{p.full}</span>
								</span>
							</span>
						</td>
						<td data-label="Status">
							<span class="cellwrap">
								<Badge tone={p.status === 'On rota' ? 'ok' : 'neutral'} dot>{p.status}</Badge>
								{#if p.until}<span class="adm-meta">until {fmtDay(p.until)}</span>{/if}
							</span>
						</td>
						<td data-label="Best way to reach">
							<span class="stacked">
								<span>{p.best || 'Not set'}</span>
								{#if p.email}<a class="mail" href="mailto:{p.email}">{p.email}</a>{/if}
							</span>
						</td>
						<td data-label="Services">{p.services || 'Not set'}</td>
						<td data-label="Most a month" class="num">{p.maxPerMonth || 'Not set'}</td>
						<td data-label="Preferences">
							{#if notes(p).length}
								<ul class="prefs">
									{#each notes(p) as n (n)}<li>{n}</li>{/each}
								</ul>
							{:else}<span class="adm-meta">None</span>{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</Table>
	{/if}
{/if}

<style>
	.who {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-width: 13rem;
	}
	/* The Roster colour as a ring, so the initial stays readable in light and dark. */
	.ring {
		box-shadow:
			inset 0 0 0 3px var(--pc),
			inset 0 0 0 4px var(--ln);
	}
	.names {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.cellwrap,
	.stacked {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
	}
	.stacked {
		flex-direction: column;
		align-items: flex-start;
	}
	.mail {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		white-space: nowrap;
		font-size: var(--t-sm);
	}
	.num {
		font-variant-numeric: tabular-nums;
	}
	.prefs {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	@media (max-width: 639px) {
		.mail {
			white-space: normal;
			overflow-wrap: anywhere;
		}
		.who {
			min-width: 0;
			padding-bottom: var(--s-3);
		}
		.stacked {
			align-items: flex-end;
			text-align: right;
		}
		.prefs {
			text-align: right;
		}
	}
	.person {
		color: inherit;
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
	}
</style>
