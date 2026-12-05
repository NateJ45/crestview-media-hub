<script lang="ts">
	// All the guides: one toolbar (counted views, then a search that filters as you type) over
	// the tree as a table. Each row says where the guide stands (Live, Draft, Changes not
	// published) in its own column, so a draft is never taken for a published guide. The row
	// opens the editor; its menu (the dots, or a right click) views, adds under, moves and
	// archives. Move and archive open a sheet that says what will happen first. Archived guides
	// can be brought back. The document library is one button away in the header.
	import { onMount } from 'svelte';
	import { pageIdsWithDrafts } from '#lib/wiki/drafts.js';
	import { enhance } from '$app/forms';
	import { replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import {
		Button,
		Chip,
		ChipRow,
		DataTable,
		EmptyState,
		Field,
		Menu,
		Sheet,
		StatusChip,
		Toolbar
	} from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import GuideTitleCell from '#lib/components/wiki/GuideTitleCell.svelte';
	import { areaLabel, AREAS } from '#lib/wiki/types.js';
	import { can } from '#lib/capabilities.js';
	import { guideCount, parentChoices, siblingsUnder, type FlatRow } from '#lib/wiki/tree-edit.js';
	import { inSentence } from '#lib/wiki/when.js';
	import { fmtAgo } from '../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const result = $derived(form as { ok?: boolean; message?: string } | null);

	const pages = $derived(data.rows.map((r) => r.page));
	const tone = (area: string) => AREAS.find((a) => a.id === area)?.tone ?? 'neutral';

	type Standing = 'state-live' | 'state-draft' | 'state-unpublished' | 'state-archived';
	type Row = {
		id: string;
		title: string;
		summary: string;
		slug: string;
		depth: number;
		area: string;
		edited: string;
		/** Where it stands for the team: live, never published, or live with changes waiting. */
		standing: Standing;
		flat?: FlatRow;
	};
	type View = 'all' | 'drafts' | 'changes' | 'archived';

	let view = $state<View>('all');
	let query = $state('');
	const live = $derived<Row[]>(
		data.rows.map((r) => ({
			id: r.page.id,
			title: r.page.title,
			summary: r.page.summary ?? '',
			slug: r.page.slug,
			depth: r.depth,
			area: r.page.area ?? '',
			edited: `${fmtAgo(r.page.updatedAt)} by ${r.page.updatedBy}`,
			standing: r.page.neverPublished
				? 'state-draft'
				: r.page.hasDraft
					? 'state-unpublished'
					: 'state-live',
			flat: r
		}))
	);
	const gone = $derived<Row[]>(
		data.archived.map((p) => ({
			id: p.id,
			title: p.title,
			summary: p.summary ?? '',
			slug: p.slug,
			depth: 0,
			area: p.area ?? '',
			edited: `Archived ${inSentence(fmtAgo(p.archivedAt ?? ''))}`,
			standing: 'state-archived'
		}))
	);
	const counts = $derived({
		all: live.length,
		drafts: live.filter((r) => r.standing === 'state-draft').length,
		changes: live.filter((r) => r.standing === 'state-unpublished').length,
		archived: gone.length
	});
	const inView = $derived(
		view === 'archived'
			? gone
			: view === 'drafts'
				? live.filter((r) => r.standing === 'state-draft')
				: view === 'changes'
					? live.filter((r) => r.standing === 'state-unpublished')
					: live
	);
	// A search or a narrowed view is a flat list: the tree only makes sense whole.
	const q = $derived(query.trim().toLowerCase());
	const flat = $derived(view !== 'all' || !!q);
	const rows = $derived(
		q ? inView.filter((r) => `${r.title} ${r.summary}`.toLowerCase().includes(q)) : inView
	);
	function clear() {
		query = '';
		view = 'all';
	}
	const columns: Column<Row>[] = [
		{ key: 'title', label: 'Guide', type: 'custom', role: 'primary', minWidth: '16rem' },
		{
			key: 'standing',
			label: 'For the team',
			type: 'custom',
			value: (r) => r.standing,
			role: 'status',
			minWidth: '11rem'
		},
		{
			key: 'area',
			label: 'Section',
			type: 'chip',
			value: (r) => (r.area ? areaLabel(r.area) : ''),
			tone: (r) => tone(r.area),
			// The phone row keeps to where it stands and when it changed, on one line.
			role: 'hide'
		},
		{ key: 'edited', label: 'Last edited', role: 'meta', minWidth: '12rem' },
		{ key: 'more', label: 'Actions', type: 'actions' }
	];
	const menuOf = (r: Row) =>
		r.flat
			? [
					...(r.standing === 'state-draft'
						? []
						: [
								{
									label: 'View as the team sees it',
									icon: 'book' as const,
									href: `/wiki/${r.slug}`
								}
							]),
					{
						label: 'Add a guide under it',
						icon: 'plus' as const,
						href: `/admin/wiki/new?parent=${r.id}`
					},
					{ label: 'Move', icon: 'route' as const, onselect: () => openMove(r.flat!) },
					{
						label: 'Archive',
						icon: 'archive' as const,
						onselect: () => openArchive(r.flat!),
						danger: true
					}
				]
			: [];

	// ---- Move ----
	let moving = $state<FlatRow | null>(null);
	let moveOpen = $state(false);
	let toParent = $state('');
	let place = $state('first');
	const parents = $derived(moving ? parentChoices(data.rows, moving.page.id) : []);
	const siblings = $derived(moving ? siblingsUnder(pages, toParent || null, moving.page.id) : []);

	/** "after the page before it", or first, for where the page is now. */
	function currentPlace(row: FlatRow): string {
		const sibs = siblingsUnder(pages, row.page.parentId, row.page.id);
		const before = sibs.filter((s) => s.position < row.page.position);
		return before.length ? `after:${before[before.length - 1].id}` : 'first';
	}
	function openMove(row: FlatRow) {
		moving = row;
		toParent = row.page.parentId ?? '';
		place = currentPlace(row);
		moveOpen = true;
	}
	function parentChanged() {
		const s = siblings;
		place = s.length ? `after:${s[s.length - 1].id}` : 'first';
	}

	// ---- Archive ----
	let archiving = $state<FlatRow | null>(null);
	let archiveOpen = $state(false);
	function openArchive(row: FlatRow) {
		archiving = row;
		archiveOpen = true;
	}

	// The editor's menu links here with ?move=<id> or ?archive=<id>: open that sheet, then
	// tidy the address so a reload does not open it again.
	// Guides with words kept in this browser (the editor's autosave) and not saved yet.
	let onDevice = $state<Set<string>>(new Set());
	onMount(() => {
		try {
			onDevice = pageIdsWithDrafts(window.localStorage);
		} catch {
			/* no store, no chips */
		}
		const q = page.url.searchParams;
		const id = q.get('move') ?? q.get('archive');
		const row = id ? data.rows.find((r) => r.page.id === id) : undefined;
		if (row) {
			if (q.has('move')) openMove(row);
			else openArchive(row);
		}
		if (id) replaceState(page.url.pathname, {});
	});

	let busy = $state(false);
	const submit = () => {
		busy = true;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
			busy = false;
			moveOpen = false;
			archiveOpen = false;
		};
	};

	const parentOptions = $derived([
		{ value: '', label: 'Top level' },
		...parents.map((p) => ({ value: p.id, label: '  '.repeat(p.depth) + p.title }))
	]);
	const placeOptions = $derived([
		{ value: 'first', label: 'First' },
		...siblings.map((s) => ({ value: `after:${s.id}`, label: `After ${s.title}` }))
	]);
	const status = $derived.by(() => {
		const waiting = [
			counts.drafts ? `${counts.drafts} not published yet` : '',
			counts.changes ? `${counts.changes} with changes waiting` : ''
		].filter(Boolean);
		return `${guideCount(live.length)}${waiting.length ? `: ${waiting.join(', ')}` : ', all published'}.`;
	});
	const VIEW_WORDS: Record<View, string> = {
		all: 'All guides',
		drafts: 'Guides not published yet',
		changes: 'Guides with changes waiting',
		archived: 'Archived guides'
	};
</script>

{#snippet primary()}
	{#if can(page.data.myRoles, 'library.manage')}
		<Button href="/admin/wiki/library" variant="secondary" icon="note">Documents</Button>
	{/if}
	<Button href="/admin/wiki/new" icon="plus">New guide</Button>
{/snippet}

<ContentHeader {status} {primary} />

{#if can(page.data.myRoles, 'courses.review') && !can(page.data.myRoles, 'training.edit')}
	<p class="adm-muted"><a href="/admin/courses/review">Course questions to check</a></p>
{/if}
{#if result?.message}<Notice bad={!result.ok}>{result.message}</Notice>{/if}

<Toolbar tour="list-tools" label="Filter the guides">
	{#snippet start()}
		<ChipRow label="Which guides">
			<Chip
				label="All"
				count={counts.all}
				selected={view === 'all'}
				onclick={() => (view = 'all')}
			/>
			{#if counts.drafts || view === 'drafts'}
				<Chip
					label="Not published yet"
					count={counts.drafts}
					selected={view === 'drafts'}
					onclick={() => (view = 'drafts')}
				/>
			{/if}
			{#if counts.changes || view === 'changes'}
				<Chip
					label="Changes waiting"
					count={counts.changes}
					selected={view === 'changes'}
					onclick={() => (view = 'changes')}
				/>
			{/if}
			<Chip
				label="Archived"
				count={counts.archived}
				selected={view === 'archived'}
				onclick={() => (view = 'archived')}
			/>
		</ChipRow>
	{/snippet}
	{#snippet search()}
		<Field
			label="Search guides"
			hideLabel
			id="g-search"
			type="search"
			icon="search"
			placeholder="Search by title or summary"
			autocomplete="off"
			bind:value={query}
		/>
	{/snippet}
</Toolbar>

<DataTable
	{columns}
	{rows}
	rowKey={(r) => r.id}
	caption={VIEW_WORDS[view]}
	href={(r) => `/admin/wiki/${r.id}`}
	rowmenu={(r) => r.flat && [menuOf(r)]}
>
	{#snippet cell(r, col)}
		{#if col.key === 'standing'}
			<StatusChip state={r.standing} variant="text" />
		{:else}
			<GuideTitleCell
				title={r.title}
				summary={r.summary}
				depth={flat ? 0 : r.depth}
				note={onDevice.has(r.id) ? 'Unsaved words on this device' : ''}
			/>
		{/if}
	{/snippet}
	{#snippet actions(r)}
		{#if r.flat}
			<Menu icon="more" label="More for {r.title}" items={menuOf(r)} />
		{:else}
			<form method="POST" action="?/restore" use:enhance={submit}>
				<Button type="submit" name="id" value={r.id} variant="secondary" size="sm" disabled={busy}>
					Bring back
				</Button>
			</form>
		{/if}
	{/snippet}
	{#snippet empty()}
		{#if q || (view !== 'all' && view !== 'archived')}
			<EmptyState kind="filtered" title="No guide matches" onclear={clear}>
				Try fewer words, or look in another view.
			</EmptyState>
		{:else if view === 'archived'}
			<EmptyState title="Nothing is archived" icon="book">
				Archived guides wait here until you bring them back.
			</EmptyState>
		{:else}
			<EmptyState title="No guides yet" icon="book">
				Start one with New guide. It stays a draft until you publish it.
			</EmptyState>
		{/if}
	{/snippet}
</DataTable>

<Sheet bind:open={moveOpen} title="Move this guide">
	{#if moving}
		<form id="move-form" class="stack" method="POST" action="?/move" use:enhance={submit}>
			<p>
				<strong>
					Moving "{moving.page.title}"{moving.below
						? `, with ${guideCount(moving.below)} under it`
						: ''}.
				</strong>
			</p>
			<Field
				type="select"
				label="Put it under"
				id="mv-parent"
				name="parent"
				bind:value={toParent}
				options={parentOptions}
				onchange={parentChanged}
			/>
			<Field
				type="select"
				label="Place"
				id="mv-place"
				name="place"
				bind:value={place}
				options={placeOptions}
			/>
		</form>
	{/if}
	{#snippet footer()}
		<Button type="submit" form="move-form" name="id" value={moving?.page.id} disabled={busy}>
			Move it
		</Button>
		<Button type="button" variant="secondary" onclick={() => (moveOpen = false)}>Cancel</Button>
	{/snippet}
</Sheet>

<Sheet bind:open={archiveOpen} title="Archive this guide?">
	{#if archiving}
		<form id="archive-form" method="POST" action="?/archive" use:enhance={submit}>
			<p>
				"{archiving.page.title}" disappears from the team's guides. You can bring it back from the
				Archived view.
			</p>
			{#if archiving.below}
				<Notice bad>
					{guideCount(archiving.below)} under it {archiving.below === 1 ? 'goes' : 'go'} too.
				</Notice>
			{/if}
		</form>
	{/if}
	{#snippet footer()}
		<Button
			type="submit"
			form="archive-form"
			name="id"
			value={archiving?.page.id}
			variant="danger"
			disabled={busy}
		>
			Archive it
		</Button>
		<Button type="button" variant="secondary" onclick={() => (archiveOpen = false)}>Keep it</Button>
	{/snippet}
</Sheet>
