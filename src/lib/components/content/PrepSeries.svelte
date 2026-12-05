<script lang="ts">
	// Sermon series for leaders: a strip of the next twelve Sundays with the series each belongs
	// to, then a list (dates, preachers, art due and status, the artwork). "Add a series" and
	// "Edit" open one sheet. Archive and "Bring back" are buttons; nothing is deleted. Art that
	// is past its due date is a calm fact in words, never red.
	import { enhance } from '$app/forms';
	import { Button, EmptyState, Field, Sheet } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import ContentList from '#lib/components/content/ContentList.svelte';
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

	let { data, form }: { data: PrepSeriesData; form?: { message?: string } | null } = $props();

	let view = $state('current');
	const live = $derived(data.series.filter((s) => !s.archivedAt));
	const groups = $derived({
		current: live.filter((s) => seriesState(s, data.today) !== 'past'),
		past: live.filter((s) => seriesState(s, data.today) === 'past').reverse(),
		archived: data.series.filter((s) => s.archivedAt)
	});
	const rows = $derived(groups[view as keyof typeof groups] ?? []);
	const status = $derived(
		`${groups.current.length} running or coming up, ${groups.past.length} past. Nothing here emails anyone.`
	);

	const strip = $derived(
		Array.from({ length: 12 }, (_, i) => {
			const date = addDaysIso(sundayOnOrAfter(data.today), i * 7);
			return { date, series: seriesFor(live, date) };
		})
	);

	const artWords = (s: Series) =>
		ART_STATUSES.find((a) => a.key === s.artStatus)?.label +
		(s.artDue ? `, due ${dayWords(s.artDue)}` : '') +
		(artLate(s, data.today) ? ', past its due date' : '');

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
			value: (s) => `${dayWords(s.firstSunday)} to ${dayWords(s.lastSunday)}`
		},
		{ key: 'who', label: 'Preaching', type: 'text', value: (s) => s.preachers || 'Not set' },
		{ key: 'art', label: 'Art', type: 'text', value: (s) => artWords(s) },
		{
			key: 'img',
			label: 'Artwork',
			type: 'text',
			value: (s) => (s.artMedia ? 'In the library' : 'None yet')
		},
		{ key: 'act', label: 'Actions', type: 'actions' }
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

	function openNew() {
		id = '';
		title = preachers = artDue = artMedia = '';
		firstSunday = lastSunday = sundayOnOrAfter(data.today);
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
	const picked = $derived(data.choices.find((c) => c.ref === `media:${artMedia}`));
</script>

<ContentList
	{status}
	{rows}
	{columns}
	rowKey={(s) => s.id}
	caption="Sermon series"
	searchLabel="Search series"
	searchHint="Title or a preacher's first name"
	searchText={(s) => `${s.title} ${s.preachers}`}
	views={[
		{ value: 'current', label: 'Running or ahead' },
		{ value: 'past', label: 'Past' },
		{ value: 'archived', label: 'Archived' }
	]}
	bind:view
	viewLegend="Which series"
>
	{#snippet primary()}
		<Button type="button" icon="plus" onclick={openNew}>Add a series</Button>
	{/snippet}
	{#snippet before()}
		<ol class="strip" aria-label="The next twelve Sundays">
			{#each strip as d (d.date)}
				<li class:none={!d.series}>
					<span class="day">{dayWords(d.date)}</span>
					<span class="what">{d.series ? d.series.title : 'No series set'}</span>
				</li>
			{/each}
		</ol>
	{/snippet}
	{#snippet actions(s: Series)}
		<Button
			type="button"
			variant="secondary"
			size="sm"
			aria-label="Edit {s.title}"
			onclick={() => openEdit(s)}
		>
			Edit
		</Button>
		{#if !s.archivedAt}
			<form method="POST" action="?/archive&id={s.id}" use:enhance style="display: inline">
				<Button type="submit" variant="quiet" size="sm" aria-label="Archive {s.title}">
					Archive
				</Button>
			</form>
		{/if}
	{/snippet}
	{#snippet empty()}
		<EmptyState title="No series here" icon="calendar">
			Add a series with its first and last Sunday and the team sees it on their Series page.
		</EmptyState>
	{/snippet}
</ContentList>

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
		{#if form?.message}<Notice bad>{form.message}</Notice>{/if}
		<Field label="Series title" id="series-title" name="title" bind:value={title} />
		<div class="form-row">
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
		<div class="form-row">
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
			<span>
				{picked ? picked.title : artMedia ? 'A picture from the library' : 'No artwork yet'}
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
	.strip {
		list-style: none;
		margin: 0 0 var(--s-4);
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(10.5rem, 1fr));
		gap: var(--s-2);
	}
	.strip li {
		display: grid;
		gap: var(--s-h);
		padding: var(--s-2) var(--s-3);
		background: var(--sf);
		border: 1px solid var(--edge);
		border-radius: var(--r-sm);
	}
	.strip li.none {
		background: var(--sf2);
	}
	.day {
		font-size: var(--t-xs);
		color: var(--ink3);
	}
	.what {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.art {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
	}
</style>
