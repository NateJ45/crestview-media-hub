<script lang="ts">
	// "Who has what": filter chips with counts, then one row per person with a neutral chip and
	// their items under their name, each with a quiet "Take off" (docs/REFERENCE.md "Assigned learning").
	// States are words beside the chip; nothing is red and "Past the date" is a plain fact.
	import { enhance } from '$app/forms';
	import { Button, Chip, ChipRow, EmptyState, StatusChip } from '#lib/components/ui/index.js';
	import Hidden from '#lib/components/ui/Hidden.svelte';
	import {
		BOARD_WORDS,
		KIND_WORDS,
		STATE_WORDS,
		type AssignKind,
		type AssignState,
		type BoardState
	} from '#lib/learning-assign.js';

	let {
		board
	}: {
		board: {
			person: string;
			state: BoardState;
			items: {
				id: string;
				kind: AssignKind;
				title: string;
				state: AssignState;
				detail: string;
				dueWords: string;
			}[];
		}[];
	} = $props();

	type Filter = 'all' | BoardState;
	let filter = $state<Filter>('all');
	const rows = $derived(board.filter((p) => filter === 'all' || p.state === filter));
	const count = (s: BoardState) => board.filter((p) => p.state === s).length;
	const tone = (s: string) => (s === 'done' ? 'ok' : s === 'started' ? 'info' : 'neutral');
	const CHIPS: BoardState[] = ['assigned', 'started', 'past', 'done', 'none'];
</script>

<div class="filters">
	<ChipRow label="Show">
		<Chip
			label="Everyone"
			selected={filter === 'all'}
			count={board.length}
			onclick={() => (filter = 'all')}
		/>
		{#each CHIPS as s (s)}
			<Chip
				label={BOARD_WORDS[s]}
				selected={filter === s}
				count={count(s)}
				onclick={() => (filter = s)}
			/>
		{/each}
	</ChipRow>
</div>
{#if !rows.length}
	<EmptyState title="Nobody here" icon="user">Nobody is in that place right now.</EmptyState>
{:else}
	<ul class="board">
		{#each rows as p (p.person)}
			<li>
				<div class="who">
					<strong><a href={`/admin/people/${encodeURIComponent(p.person)}`}>{p.person}</a></strong>
					<StatusChip label={BOARD_WORDS[p.state]} tone={tone(p.state)} />
				</div>
				{#if p.items.length}
					<ul class="items">
						{#each p.items as it (it.id)}
							<li>
								<span class="what">
									<span class="adm-meta">{KIND_WORDS[it.kind]}</span>
									{it.title}
								</span>
								<span class="adm-meta">
									{[STATE_WORDS[it.state], it.detail, it.dueWords].filter(Boolean).join(' · ')}
								</span>
								<form method="POST" action="?/end" use:enhance>
									<Hidden fields={{ id: it.id }} />
									<Button
										type="submit"
										variant="quiet"
										size="sm"
										aria-label={`Take ${it.title} off ${p.person}'s list`}
									>
										Take off
									</Button>
								</form>
							</li>
						{/each}
					</ul>
				{/if}
			</li>
		{/each}
	</ul>
{/if}

<style>
	.filters {
		padding: var(--s-3) var(--s-4);
	}
	.board,
	.items {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.board > li {
		padding: var(--s-3) var(--s-4);
		border-top: 1px solid var(--ln);
	}
	.who {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: 2.75rem;
	}
	.items {
		display: grid;
		gap: var(--s-2);
		padding-top: var(--s-1);
	}
	.items > li {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: var(--s-1) var(--s-3);
		align-items: center;
	}
	.what {
		overflow-wrap: anywhere;
	}
	.items .adm-meta {
		grid-column: 1;
	}
	.items form {
		grid-column: 2;
		grid-row: 1 / span 2;
	}
</style>
