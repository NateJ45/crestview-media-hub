<script lang="ts">
	// Sermon series for leaders (on /my/series, `?view=manage`; the page draws the header and
	// binds `adding`, the "Add a series" button's request to open the sheet): a ribbon of the next twelve Sundays (one block per run of
	// Sundays, as wide as the run is long; a gap is a dashed block that starts a series there),
	// then one toolbar (counted views and a search) over a table: Sundays, preachers, where the
	// art stands and the artwork itself. A row or a block opens the one sheet, which also holds
	// Archive; nothing is deleted. Art that is past its due date is a calm fact in words, never
	// red.
	import { enhance, type SubmitFunction } from '$app/forms';
	import { menuAction, postAction } from '#lib/forms/enhance.js';
	import { toast } from '#lib/toast.svelte.js';
	import {
		Button,
		DataTable,
		EmptyState,
		Field,
		Sheet,
		StatusChip,
		Toolbar,
		ViewMenu
	} from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import MediaChoiceSheet from '#lib/components/content/MediaChoiceSheet.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import {
		ART_STATUSES,
		addDaysIso,
		artLate,
		dayWords,
		seriesFor,
		seriesState,
		sundayOnOrAfter,
		type Series
	} from '#lib/prep.js';
	import type { PrepSeriesData } from '#lib/prep.js';

	let {
		data,
		form,
		adding = $bindable(false)
	}: {
		data: PrepSeriesData;
		form?: { message?: string } | null;
		/** The page header's "Add a series" sets this; the sheet opens and it is cleared. */
		adding?: boolean;
	} = $props();

	type View = 'current' | 'past' | 'archived';
	let view = $state<View>('current');
	let query = $state('');
	const q = $derived(query.trim().toLowerCase());
	const views: { value: View; label: string }[] = [
		{ value: 'current', label: 'Running or ahead' },
		{ value: 'past', label: 'Past' },
		{ value: 'archived', label: 'Archived' }
	];
	const live = $derived(data.series.filter((s) => !s.archivedAt));
	const groups = $derived({
		current: live.filter((s) => seriesState(s, data.today) !== 'past'),
		past: live.filter((s) => seriesState(s, data.today) === 'past').reverse(),
		archived: data.series.filter((s) => s.archivedAt)
	});
	const rows = $derived(
		groups[view].filter((s) => !q || `${s.title} ${s.preachers}`.toLowerCase().includes(q))
	);
	const strip = $derived(
		Array.from({ length: 12 }, (_, i) => {
			const date = addDaysIso(sundayOnOrAfter(data.today), i * 7);
			return { date, series: seriesFor(live, date) };
		})
	);
	const unset = $derived(strip.filter((d) => !d.series).length);
	const status = $derived(
		`${groups.current.length} running or coming up${unset ? `, ${unset} of the next twelve Sundays with no series` : ''}.`
	);

	// The ribbon: consecutive Sundays in the same series (or in none) are one run.
	type Run = { first: string; last: string; n: number; series: Series | undefined };
	const runs = $derived.by(() => {
		const out: Run[] = [];
		for (const d of strip) {
			const prev = out.at(-1);
			if (prev && prev.series?.id === d.series?.id) {
				prev.last = d.date;
				prev.n += 1;
			} else out.push({ first: d.date, last: d.date, n: 1, series: d.series });
		}
		return out;
	});
	const runWords = (r: Run) =>
		r.n === 1 ? dayWords(r.first) : `${dayWords(r.first)} to ${dayWords(r.last)} · ${r.n} Sundays`;

	const artLabel = (s: Series) => ART_STATUSES.find((a) => a.key === s.artStatus)?.label ?? '';
	const artDueWords = (s: Series) =>
		s.artDue
			? `Due ${dayWords(s.artDue)}${artLate(s, data.today) ? ', past its due date' : ''}`
			: '';
	const artWords = (s: Series) => [artLabel(s), artDueWords(s)].filter(Boolean).join('. ');
	const artSrc = (s: Series) =>
		s.artMedia ? (data.choices.find((c) => c.ref === `media:${s.artMedia}`)?.src ?? null) : null;

	const columns: Column<Series>[] = [
		{
			key: 'title',
			label: 'Series',
			type: 'text',
			role: 'primary',
			sortable: true,
			value: (s) => s.title
		},
		{
			key: 'dates',
			label: 'Sundays',
			type: 'text',
			role: 'secondary',
			value: (s) => `${dayWords(s.firstSunday)} to ${dayWords(s.lastSunday)}`
		},
		{ key: 'who', label: 'Preaching', type: 'text', role: 'meta', value: (s) => s.preachers },
		{ key: 'art', label: 'Art', type: 'custom', role: 'detail', value: (s) => artWords(s) },
		{
			key: 'img',
			label: 'Artwork',
			type: 'custom',
			role: 'hide',
			value: (s) => (s.artMedia ? 'Picked' : '')
		},
		{ key: 'act', label: 'Actions', type: 'actions', role: 'hide' }
	];

	let open = $state(false);
	let busy = $state(false);
	let pickOpen = $state(false);
	let id = $state('');
	let title = $state('');
	let firstSunday = $state('');
	let lastSunday = $state('');
	let preachers = $state('');
	let artDue = $state('');
	let artStatus = $state('not-started');
	let artMedia = $state('');
	let artNoPeople = $state(false);

	function openNew(first = sundayOnOrAfter(data.today), last = first) {
		id = '';
		title = preachers = artDue = artMedia = '';
		firstSunday = first;
		lastSunday = last;
		artStatus = 'not-started';
		artNoPeople = false;
		open = true;
	}
	function openEdit(s: Series) {
		id = s.id;
		title = s.title;
		firstSunday = s.firstSunday;
		lastSunday = s.lastSunday;
		preachers = s.preachers;
		artDue = s.artDue;
		artStatus = s.artStatus;
		artMedia = s.artMedia;
		artNoPeople = s.artNoPeople;
		open = true;
	}
	$effect(() => {
		if (adding) {
			openNew();
			adding = false;
		}
	});
	const picked = $derived(data.choices.find((c) => c.ref === `media:${artMedia}`));
	const editing = $derived(data.series.find((x) => x.id === id));
	/** Archive is one tap, so the toast offers the series back. */
	const offerBack = (seriesId: string, name: string) =>
		toast.show({
			message: `Archived ${name}.`,
			undo: () => postAction('?/restore&id=' + seriesId, {})
		});
	const archiving =
		(seriesId: string, name: string): SubmitFunction =>
		() =>
		async ({ result, update }) => {
			open = false;
			await update({ reset: false });
			if (result.type === 'success') offerBack(seriesId, name);
		};
</script>

<p class="status">{status}</p>

{#if form?.message && !open}<Notice bad>{form.message}</Notice>{/if}

<!-- Only the Sundays still without a series: the table below holds the series themselves. -->
{#if unset}
	<ol class="ribbon" aria-label="Sundays with no series, in the next twelve">
		{#each runs.filter((r) => !r.series) as r (r.first)}
			<li style:--n={r.n}>
				<button type="button" class="run gap" onclick={() => openNew(r.first, r.last)}>
					<span class="what">No series set</span>
					<span class="span">{runWords(r)}</span>
					<span class="visually-hidden">. Add a series for these Sundays.</span>
				</button>
			</li>
		{/each}
	</ol>
{/if}

<Toolbar tour="list-tools" label="Filter the series">
	{#snippet start()}
		<ViewMenu
			options={views.map((v) => ({
				value: v.value,
				label: v.label,
				count: groups[v.value].length
			}))}
			value={view}
			onpick={(v) => (view = v as typeof view)}
		/>
	{/snippet}
	{#snippet search()}
		<Field
			label="Search series"
			hideLabel
			id="series-search"
			type="search"
			icon="search"
			placeholder="Search by title or preacher"
			autocomplete="off"
			bind:value={query}
		/>
	{/snippet}
</Toolbar>

<DataTable
	{columns}
	{rows}
	rowKey={(s) => s.id}
	caption="Sermon series"
	onrowclick={openEdit}
	rowmenu={(s) => [
		[
			{ label: 'Edit', icon: 'edit', onselect: () => openEdit(s) },
			!s.archivedAt && {
				label: 'Archive',
				icon: 'archive',
				onselect: async () => {
					await menuAction('?/archive&id=' + s.id, {});
					offerBack(s.id, s.title);
				}
			},
			!!s.archivedAt && {
				label: 'Bring back',
				icon: 'history',
				onselect: () => menuAction('?/restore&id=' + s.id, {}, 'Brought back.')
			}
		]
	]}
>
	{#snippet cell(s, col)}
		{#if col.key === 'art'}
			<span class="artcell">
				<StatusChip
					label={artLabel(s)}
					tone={s.artStatus === 'done' ? 'ok' : s.artStatus === 'in-progress' ? 'info' : 'neutral'}
				/>
				{#if artDueWords(s) && s.artStatus !== 'done'}
					<span class="due">{artDueWords(s)}</span>
				{/if}
			</span>
		{:else if col.key === 'img'}
			{@const src = artSrc(s)}
			{#if src}
				<img class="thumb" {src} alt="" loading="lazy" />
			{:else if s.artMedia}
				<span class="due">Picked</span>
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
			onclick={() => openEdit(s)}
		>
			Edit
		</Button>
		{#if !s.archivedAt}
			<form
				method="POST"
				action="?/archive&id={s.id}"
				use:enhance={archiving(s.id, s.title)}
				style="display: inline"
			>
				<Button type="submit" variant="quiet" size="sm" aria-label="Archive {s.title}">
					Archive
				</Button>
			</form>
		{:else}
			<form method="POST" action="?/restore&id={s.id}" use:enhance style="display: inline">
				<Button type="submit" variant="quiet" size="sm" aria-label="Bring back {s.title}">
					Bring back
				</Button>
			</form>
		{/if}
	{/snippet}
	{#snippet empty()}
		{#if q}
			<EmptyState kind="filtered" title="No series matches" onclear={() => (query = '')}>
				Try fewer words, or look in another view.
			</EmptyState>
		{:else}
			<EmptyState
				title={view === 'archived'
					? 'Nothing is archived'
					: view === 'past'
						? 'No past series yet'
						: 'No series running or ahead'}
				icon="calendar"
			>
				{view === 'current'
					? 'Add a series with its first and last Sunday and the team sees it on their Series page.'
					: 'A series moves here by itself.'}
			</EmptyState>
		{/if}
	{/snippet}
</DataTable>

<Sheet bind:open title={id ? 'Edit the series' : 'Add a series'}>
	<form
		id="series-form"
		method="POST"
		action={id ? `?/save&id=${id}` : '?/save'}
		class="stack"
		use:enhance={() => {
			busy = true;
			return async ({ update, result }) => {
				await update({ reset: false });
				if (result.type === 'success') open = false;
				busy = false;
			};
		}}
	>
		{#if form?.message && open}<Notice bad>{form.message}</Notice>{/if}
		<Field label="Series title" id="series-title" name="title" bind:value={title} />
		<div class="pair">
			<Field
				label="First Sunday"
				id="series-first"
				name="firstSunday"
				type="date"
				bind:value={firstSunday}
			/>
			<Field
				label="Last Sunday"
				id="series-last"
				name="lastSunday"
				type="date"
				bind:value={lastSunday}
			/>
		</div>
		<Field
			label="Preaching"
			id="series-who"
			name="preachers"
			bind:value={preachers}
			hint="First names, separated by commas. No emails or numbers."
		/>
		<div class="pair">
			<Field
				label="Art due"
				id="series-due"
				name="artDue"
				type="date"
				bind:value={artDue}
				optional
			/>
			<Field
				label="Art status"
				id="series-art"
				name="artStatus"
				type="select"
				options={ART_STATUSES.map((a) => ({ value: a.key, label: a.label }))}
				bind:value={artStatus}
			/>
		</div>
		<input type="hidden" name="artMedia" value={artMedia} />
		<div class="art">
			{#if picked?.src}<img class="thumb" src={picked.src} alt="" />{/if}
			<span class="artname">
				<span class="lbl">Artwork</span>
				{picked ? picked.title : artMedia ? 'A picture from the library' : 'None picked yet'}
			</span>
			<Button type="button" variant="secondary" size="sm" onclick={() => (pickOpen = true)}>
				{artMedia ? 'Change artwork' : 'Pick the artwork'}
			</Button>
		</div>
		<Field
			type="checkbox"
			label="Nobody is in this picture"
			id="series-nopeople"
			name="artNoPeople"
			bind:checked={artNoPeople}
			hint="Needed only when the picture has no release on file. A picture with people in it needs its release."
		/>
	</form>
	{#if editing && !editing.archivedAt}
		<form
			method="POST"
			action="?/archive&id={id}"
			class="put-away"
			use:enhance={archiving(id, title)}
		>
			<Button type="submit" variant="quiet">Archive this series</Button>
		</form>
	{/if}
	{#snippet footer()}
		<Button type="submit" form="series-form" disabled={busy}>{busy ? 'Saving...' : 'Save'}</Button>
		<Button type="button" variant="secondary" onclick={() => (open = false)}>Cancel</Button>
	{/snippet}
</Sheet>

<MediaChoiceSheet
	bind:open={pickOpen}
	title="Pick the artwork"
	items={data.choices}
	value={artMedia ? `media:${artMedia}` : null}
	none="No artwork"
	empty="No pictures in the library yet. Add one in the media library first."
	onpick={(ref) => {
		artMedia = ref ? ref.replace(/^media:/, '') : '';
		pickOpen = false;
	}}
/>

<style>
	.status {
		margin: 0 0 var(--s-3);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	/* The ribbon: one block per run of Sundays, as wide as the run is long. */
	.ribbon {
		list-style: none;
		margin: 0 0 var(--s-4);
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.ribbon li {
		flex: var(--n) 1 0;
		min-width: min(100%, 11rem);
		display: grid;
	}
	.run {
		display: grid;
		gap: var(--s-h);
		align-content: start;
		min-height: var(--tap);
		padding: var(--s-2) var(--s-3);
		background: var(--sf);
		border: 1px solid var(--edge);
		border-top: var(--ring-w-2) solid var(--acc);
		border-radius: var(--r-sm);
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
		transition: background var(--dur-1) var(--ease-out);
	}
	.run:hover {
		background: var(--sf2);
	}
	.run:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.run.gap {
		background: transparent;
		border-style: dashed;
		border-top: 1px dashed var(--edge);
	}
	.run.gap .what {
		color: var(--ink2);
		font-weight: var(--w-regular);
	}
	.what {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.span,
	.due {
		font-size: var(--t-xs);
		color: var(--ink2);
	}
	.artcell {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
	}
	.thumb {
		display: block;
		width: 4rem;
		aspect-ratio: 16 / 9;
		object-fit: cover;
		border-radius: var(--r-xs);
		box-shadow: var(--ring);
	}
	.art {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
	}
	.artname {
		flex: 1 1 8rem;
		display: grid;
		min-width: 0;
	}
	.lbl {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.put-away {
		margin-top: var(--s-4);
		padding-top: var(--s-3);
		border-top: 1px solid var(--ln);
	}
	@media (max-width: 639.98px) {
		.ribbon li {
			flex-basis: 100%;
		}
	}
	/* Two short fields side by side, their boxes on one line (neither carries a hint). */
	.pair {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: var(--s-3);
		align-items: start;
	}
</style>
