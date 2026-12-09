<script lang="ts">
	import { churchDay } from '#lib/church-clock.js';
	// "Who has what": one table of everything leaders have given, a row per person and item
	// (docs/REFERENCE.md "Assigned learning"). Chips narrow it by where it is (All, Open, Done, Past the
	// date), a search finds a person or a thing, a select narrows by kind. States are words
	// beside the chip; nothing is red and "Past the date" is a plain fact (a done item is never
	// past). "End" takes a row off a list and deletes nothing.
	import { enhance } from '$app/forms';
	import { menuAction } from '#lib/forms/enhance.js';
	import {
		Button,
		Chip,
		ChipRow,
		DataTable,
		EmptyState,
		Field,
		Toolbar,
		type Column
	} from '#lib/components/ui/index.js';
	import Hidden from '#lib/components/ui/Hidden.svelte';
	import { fitFrame } from '#lib/fit-frame.js';
	import { toast } from '#lib/toast.svelte.js';
	import {
		ASSIGN_KINDS,
		KIND_WORDS,
		STATE_WORDS,
		isPast,
		shortDate,
		type AssignKind,
		type AssignState
	} from '#lib/learning-assign.js';

	type Item = {
		id: string;
		kind: AssignKind;
		title: string;
		state: AssignState;
		detail: string;
		due?: string;
		dueWords: string;
		by?: string;
		createdAt?: string;
	};

	let {
		board,
		today,
		ongive,
		base = ''
	}: {
		board: { person: string; items: Item[] }[];
		today: string;
		ongive: () => void;
		/** The page whose actions answer (Team training posts to /admin/training/assigned). */
		base?: string;
	} = $props();

	type Row = Item & { person: string; progress: string; given: string };
	type Filter = 'all' | 'open' | 'done' | 'past';
	let filter = $state<Filter>('all');
	let kind = $state('');
	let q = $state('');

	const first = (n: string) => n.split(/\s+/)[0] ?? n;
	const all = $derived<Row[]>(
		board.flatMap((p) =>
			p.items.map((it) => ({
				...it,
				person: p.person,
				progress: [STATE_WORDS[it.state], it.detail].filter(Boolean).join(', '),
				given: [it.by ? first(it.by) : '', it.createdAt ? shortDate(churchDay(it.createdAt)) : '']
					.filter(Boolean)
					.join(', ')
			}))
		)
	);
	const past = (r: Row) => isPast(r.due ?? '', r.state, today);
	const counts = $derived({
		all: all.length,
		open: all.filter((r) => r.state !== 'done').length,
		done: all.filter((r) => r.state === 'done').length,
		past: all.filter(past).length
	});
	const rows = $derived(
		all.filter((r) => {
			if (filter === 'open' && r.state === 'done') return false;
			if (filter === 'done' && r.state !== 'done') return false;
			if (filter === 'past' && !past(r)) return false;
			if (kind && r.kind !== kind) return false;
			const w = q.trim().toLowerCase();
			return !w || `${r.person} ${r.title}`.toLowerCase().includes(w);
		})
	);

	const kindOptions = [
		{ value: '', label: 'Every kind' },
		...ASSIGN_KINDS.map((k) => ({ value: k, label: KIND_WORDS[k] }))
	];

	const columns: Column<Row>[] = [
		{ key: 'person', label: 'Person', role: 'primary', sortable: true },
		{ key: 'title', label: 'Given', role: 'secondary', minWidth: '10rem', sortable: true },
		{
			key: 'kind',
			label: 'Kind',
			type: 'chip',
			role: 'secondary',
			value: (r) => KIND_WORDS[r.kind]
		},
		{
			key: 'progress',
			label: 'Where it is',
			type: 'chip',
			role: 'status',
			tone: (r) => (r.state === 'done' ? 'ok' : r.state === 'started' ? 'info' : 'neutral')
		},
		{ key: 'given', label: 'Given by', role: 'meta' },
		{ key: 'dueWords', label: 'Date', role: 'meta' },
		{ key: 'actions', label: 'Actions', type: 'actions', role: 'meta' }
	];
</script>

{#snippet end(r: Row)}
	<form
		method="POST"
		action="{base}?/end"
		use:enhance={() =>
			async ({ result, update }) => {
				await update({ reset: false });
				const msg = String(
					((result.type === 'success' || result.type === 'failure') && result.data?.message) || ''
				);
				if (msg) toast.show({ message: msg, tone: result.type === 'success' ? 'ok' : undefined });
			}}
	>
		<Hidden fields={{ id: r.id }} />
		<Button type="submit" variant="quiet" size="sm" aria-label="End: {r.title} for {r.person}">
			End
		</Button>
	</form>
{/snippet}

<DataTable
	{columns}
	{rows}
	rowKey={(r) => r.id}
	caption="Learning given to people"
	href={(r) => `/admin/people/${encodeURIComponent(r.person)}`}
	phoneFacts={3}
	rowmenu={(r) => [
		[{ label: 'End', icon: 'close', onselect: () => menuAction(`${base}?/end`, { id: r.id }) }]
	]}
>
	{#snippet toolbar()}
		{#if all.length}
			<Toolbar label="Filter what was given" active={kind ? 1 : 0}>
				{#snippet start()}
					<ChipRow label="Where it is">
						<Chip
							label="All"
							count={counts.all}
							selected={filter === 'all'}
							onclick={() => (filter = 'all')}
						/>
						<Chip
							label="Open"
							count={counts.open}
							selected={filter === 'open'}
							onclick={() => (filter = 'open')}
						/>
						<Chip
							label="Done"
							count={counts.done}
							selected={filter === 'done'}
							onclick={() => (filter = 'done')}
						/>
						{#if counts.past}
							<Chip
								label="Past the date"
								count={counts.past}
								selected={filter === 'past'}
								onclick={() => (filter = 'past')}
							/>
						{/if}
					</ChipRow>
				{/snippet}
				{#snippet search()}
					<Field
						type="search"
						id="al-find"
						label="Find a person or thing"
						hideLabel
						icon="search"
						placeholder="Find a person or thing"
						autocomplete="off"
						bind:value={q}
					/>
				{/snippet}
				{#snippet end()}
					<Field
						type="select"
						id="al-kind"
						label="Kind"
						hideLabel
						options={kindOptions}
						bind:value={kind}
					/>
				{/snippet}
			</Toolbar>
		{/if}
	{/snippet}
	{#snippet actions(r)}
		{@render end(r)}
	{/snippet}
	{#snippet empty()}
		<div class="fill" use:fitFrame>
			{#if all.length}
				<EmptyState kind="filtered" onclear={() => ((filter = 'all'), (kind = ''), (q = ''))} />
			{:else}
				<EmptyState icon="book" title="Nothing given yet">
					Give a course, guide, path or link to people. Nothing on the Training tab changes.
					{#snippet action()}
						<Button type="button" icon="plus" onclick={ongive}>Give learning</Button>
					{/snippet}
				</EmptyState>
			{/if}
		</div>
	{/snippet}
</DataTable>

<style>
	.fill {
		display: grid;
		place-content: center;
		padding: var(--s-6) var(--s-4);
	}
	@media (min-width: 1024px) {
		.fill {
			min-height: var(--fit-h, auto);
		}
	}
</style>
