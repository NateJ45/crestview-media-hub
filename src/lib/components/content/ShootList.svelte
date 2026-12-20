<script lang="ts">
	// Shoots for leaders, the "Manage" view of the Shoots page (docs/REFERENCE.md "Shoot board"):
	// one toolbar (Coming up, Past and Archived as counted views, then a search) over a table with
	// one row per shoot: the day over its time, the title, the place, photo or video, spots, who has
	// a spot and the album. A row opens the one sheet (ShootSheet) that also posts a new shoot;
	// Archive sits in the row from 720px and in the sheet, so a phone row is the shoot and nothing
	// else. Nothing is ever deleted. "Ask someone" and "Post a shoot" live in that sheet.
	import { enhance } from '$app/forms';
	import type { ComponentProps } from 'svelte';
	import {
		Button,
		Chip,
		ChipRow,
		DataTable,
		EmptyState,
		Field,
		StatusChip,
		Toolbar
	} from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import {
		KIND_WORDS,
		isPast,
		spotsWords,
		timeWords,
		type Shoot,
		type ShootJob,
		type ShootKind
	} from '#lib/shoots.js';
	import { dayWords as fmtDay } from '#lib/prep.js';
	import { menuAction } from '#lib/forms/enhance.js';
	import MarkedNames from '#lib/components/minors/MarkedNames.svelte';

	let {
		data,
		form,
		onedit
	}: {
		data: {
			shoots: Shoot[];
			today: string;
			under18: ComponentProps<typeof MarkedNames>['under18'];
			/** "Ask someone": the Creative rota's names, and each upcoming shoot's asks. */
			askable?: string[];
			team?: { key: string; name: string }[];
			on?: Record<string, { key: string; name: string; job: ShootJob; uploaded: boolean }[]>;
			asks?: Record<string, { id: string; person: string; open: boolean; words: string }[]>;
		};
		form?: { message?: string } | null;
		/** Open the sheet on a shoot (ShootSheet.openEdit). */
		onedit: (s: Shoot) => void;
	} = $props();

	type View = 'upcoming' | 'past' | 'archived';
	let view = $state<View>('upcoming');
	let query = $state('');
	const q = $derived(query.trim().toLowerCase());
	const live = $derived(data.shoots.filter((s) => s.status !== 'archived'));
	const groups = $derived({
		upcoming: live.filter((s) => s.status === 'open' && !isPast(s, data.today)),
		past: live.filter((s) => s.status === 'done' || isPast(s, data.today)).reverse(),
		archived: data.shoots.filter((s) => s.status === 'archived')
	});
	const rows = $derived(
		groups[view].filter(
			(s) =>
				!q ||
				`${s.title} ${s.place} ${s.claims.map((c) => c.person).join(' ')}`.toLowerCase().includes(q)
		)
	);
	const views: { value: View; label: string }[] = [
		{ value: 'upcoming', label: 'Coming up' },
		{ value: 'past', label: 'Past' },
		{ value: 'archived', label: 'Archived' }
	];

	const uploads = (s: Shoot) => s.claims.filter((c) => c.uploadedAt).length;
	const needsLink = $derived(
		live.filter((s) => uploads(s) > 0 && !s.albumUrl && s.status !== 'archived').length
	);
	const waiting = $derived(
		live.filter((s) => isPast(s, data.today) && s.claims.some((c) => !c.uploadedAt)).length
	);
	const status = $derived(
		[
			`${groups.upcoming.length} coming up`,
			waiting ? `${waiting} waiting for uploads` : '',
			needsLink ? `${needsLink} without an album link` : ''
		]
			.filter(Boolean)
			.join(', ') + '. Nothing here emails anyone.'
	);

	const kindTone = (k: ShootKind) => (k === 'video' ? 'video' : 'photo');
	const columns: Column<Shoot>[] = [
		{
			key: 'when',
			label: 'When',
			type: 'custom',
			role: 'secondary',
			sortable: true,
			value: (s) => `${s.date} ${s.start}`
		},
		{
			key: 'title',
			label: 'Shoot',
			role: 'primary',
			value: (s) => s.title
		},
		{ key: 'place', label: 'Where', role: 'meta', value: (s) => s.place },
		{
			key: 'kind',
			label: 'Kind',
			type: 'chip',
			role: 'status',
			value: (s) => KIND_WORDS[s.kind],
			tone: (s) => kindTone(s.kind)
		},
		{ key: 'spots', label: 'Spots', type: 'custom', role: 'meta', value: (s) => spotsWords(s) },
		{
			key: 'who',
			label: 'Who has a spot',
			type: 'custom',
			role: 'detail',
			phoneHide: (s) => !s.claims.length,
			value: (s) => s.claims.map((c) => c.person).join(', ')
		},
		{
			key: 'album',
			label: 'Album',
			type: 'custom',
			role: 'detail',
			phoneHide: (s) => !s.albumUrl && !uploads(s),
			value: (s) => (s.albumUrl ? 'Open the album' : uploads(s) ? 'Needs a link' : '')
		},
		{ key: 'act', label: 'Actions', type: 'actions', role: 'hide' }
	];
</script>

<p class="status">{status}</p>

{#if form?.message}<Notice bad>{form.message}</Notice>{/if}

<Toolbar tour="list-tools" label="Filter the shoots">
	{#snippet start()}
		<ChipRow label="Which shoots">
			{#each views as v (v.value)}
				<Chip
					label={v.label}
					count={groups[v.value].length}
					selected={view === v.value}
					onclick={() => (view = v.value)}
				/>
			{/each}
		</ChipRow>
	{/snippet}
	{#snippet search()}
		<Field
			label="Search shoots"
			hideLabel
			id="shoot-search"
			type="search"
			icon="search"
			placeholder="Search by title, place or name"
			autocomplete="off"
			bind:value={query}
		/>
	{/snippet}
</Toolbar>

<DataTable
	{columns}
	{rows}
	rowKey={(s) => s.id}
	caption="Creative team shoots"
	onrowclick={onedit}
	phoneFacts={3}
	rowmenu={(s) => [
		[
			{ label: 'Edit', icon: 'edit', onselect: () => onedit(s) },
			s.status === 'open' &&
				s.date >= data.today &&
				!!data.askable && { label: 'Add people', icon: 'user-plus', onselect: () => onedit(s) },
			!!s.albumUrl && { label: 'Open the album', icon: 'external', href: s.albumUrl, newTab: true },
			{
				label: s.status === 'archived' ? 'Bring back' : 'Archive',
				icon: 'archive',
				onselect: () =>
					menuAction(`?/status&id=${s.id}&to=${s.status === 'archived' ? 'open' : 'archived'}`, {})
			}
		]
	]}
>
	{#snippet cell(s, col)}
		{#if col.key === 'when'}
			<span class="when">
				<span class="day">{fmtDay(s.date)}</span>
				<span class="time">{timeWords(s)}</span>
			</span>
		{:else if col.key === 'spots'}
			<span class="nw">{spotsWords(s)}</span>
		{:else if col.key === 'who'}
			{#each data.asks?.[s.id] ?? [] as a (a.id)}
				<span class="ask-note">{a.words}</span>
			{/each}
			{#if s.claims.length}
				<MarkedNames
					under18={data.under18}
					people={s.claims.map((c) => ({
						name: c.person,
						note: `(${c.job})${c.uploadedAt ? ', uploaded' : ''}`
					}))}
				/>
			{/if}
		{:else if col.key === 'album'}
			{#if s.albumUrl}
				<a class="album" href={s.albumUrl} target="_blank" rel="noopener noreferrer">
					Open the album<span class="visually-hidden"> (opens a new tab)</span>
				</a>
			{:else if uploads(s)}
				<StatusChip label="Needs a link" tone="info" />
			{/if}
		{/if}
	{/snippet}
	{#snippet actions(s)}
		<Button
			type="button"
			variant="secondary"
			size="sm"
			icon="edit"
			aria-label="Edit {s.title}"
			onclick={() => onedit(s)}
		>
			Edit
		</Button>
		<form
			method="POST"
			action="?/status&id={s.id}&to={s.status === 'archived' ? 'open' : 'archived'}"
			use:enhance
			style="display: inline"
		>
			<Button
				type="submit"
				variant="quiet"
				size="sm"
				aria-label="{s.status === 'archived' ? 'Bring back' : 'Archive'} {s.title}"
			>
				{s.status === 'archived' ? 'Bring back' : 'Archive'}
			</Button>
		</form>
	{/snippet}
	{#snippet empty()}
		{#if q}
			<EmptyState kind="filtered" title="No shoot matches" onclear={() => (query = '')}>
				Try fewer words, or look in another view.
			</EmptyState>
		{:else}
			<EmptyState
				title={view === 'archived'
					? 'Nothing is archived'
					: view === 'past'
						? 'No past shoots yet'
						: 'No shoots coming up'}
				icon="camera"
			>
				{view === 'archived'
					? 'An archived shoot waits here until you bring it back.'
					: 'Post a shoot and the Creative team sees it on their Shoots page and in For you.'}
			</EmptyState>
		{/if}
	{/snippet}
</DataTable>

<style>
	.status {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.ask-note {
		display: block;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.when {
		display: grid;
		white-space: nowrap;
	}
	.time {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.nw,
	.album {
		white-space: nowrap;
	}
	@media (max-width: 719.98px) {
		/* The phone row's one muted line: the day and its time side by side. */
		.when {
			display: inline;
		}
		.time {
			font-size: inherit;
		}
	}
</style>
