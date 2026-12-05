<script lang="ts">
	// All the guides as a list template: search, Published or Archived, edit (the row), and a
	// worded "More" menu for view, move, add under and archive. Move and archive open a sheet
	// that says what will happen first. Archived guides can be brought back.
	import { onMount } from 'svelte';
	import { pageIdsWithDrafts } from '#lib/wiki/drafts.js';
	import { enhance } from '$app/forms';
	import { replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { Button, EmptyState, Field, Menu, Sheet, StatusChip } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import ContentList from '#lib/components/content/ContentList.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import { areaLabel, AREAS } from '#lib/wiki/types.js';
	import LibrarySwitch from '#lib/components/library/LibrarySwitch.svelte';
	import { can } from '#lib/capabilities.js';
	import { guideCount, parentChoices, siblingsUnder, type FlatRow } from '#lib/wiki/tree-edit.js';
	import { inSentence } from '#lib/wiki/when.js';
	import { fmtAgo } from '../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const result = $derived(form as { ok?: boolean; message?: string } | null);

	const pages = $derived(data.rows.map((r) => r.page));
	const tone = (area: string) => AREAS.find((a) => a.id === area)?.tone ?? 'neutral';

	type Row = {
		id: string;
		title: string;
		slug: string;
		depth: number;
		area: string;
		edited: string;
		/** Never published, or published with saved changes waiting. */
		draft?: 'never' | 'changes';
		flat?: FlatRow;
	};

	let view = $state('published');
	const rows = $derived<Row[]>(
		view === 'archived'
			? data.archived.map((p) => ({
					id: p.id,
					title: p.title,
					slug: p.slug,
					depth: 0,
					area: '',
					edited: `Archived ${inSentence(fmtAgo(p.archivedAt ?? ''))}`
				}))
			: data.rows.map((r) => ({
					id: r.page.id,
					title: r.page.title,
					slug: r.page.slug,
					depth: r.depth,
					area: r.page.area ?? '',
					edited: `${inSentence(fmtAgo(r.page.updatedAt))} by ${r.page.updatedBy}`,
					draft: r.page.neverPublished ? 'never' : r.page.hasDraft ? 'changes' : undefined,
					flat: r
				}))
	);
	const columns: Column<Row>[] = [
		{ key: 'title', label: 'Guide', type: 'custom' },
		{
			key: 'area',
			label: 'Area',
			type: 'chip',
			value: (r) => (r.area ? areaLabel(r.area) : ''),
			tone: (r) => tone(r.area)
		},
		{ key: 'edited', label: 'Last edited' },
		{ key: 'more', label: 'Actions', type: 'actions' }
	];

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

	/** A guide's "More" list: the button's menu and the row's context menu are this one list. */
	const guideMenu = (flat: FlatRow, slug: string) => [
		{ label: 'View as the team sees it', href: `/wiki/${slug}` },
		{ label: 'Add a guide under it', href: `/admin/wiki/new?parent=${flat.page.id}` },
		{ label: 'Move', onselect: () => openMove(flat) },
		{ label: 'Archive', onselect: () => openArchive(flat), danger: true }
	];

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
	const status = $derived(
		`${guideCount(data.rows.length)}${data.archived.length ? `, ${data.archived.length} archived` : ''}`
	);
</script>

<ContentList
	{status}
	{rows}
	{columns}
	rowKey={(r) => r.id}
	caption={view === 'archived' ? 'Archived guides' : 'All guides'}
	href={(r) => `/admin/wiki/${r.id}`}
	rowmenu={(r) => r.flat && [guideMenu(r.flat, r.slug)]}
	searchLabel="Search guides"
	searchHint="Guide title"
	searchText={(r) => r.title}
	views={[
		{ value: 'published', label: 'Published' },
		{ value: 'archived', label: 'Archived' }
	]}
	bind:view
	viewLegend="Which guides"
>
	{#snippet primary()}
		<Button href="/admin/wiki/new" icon="plus">New guide</Button>
	{/snippet}
	{#snippet before()}
		{#if can(page.data.myRoles, 'library.manage')}<LibrarySwitch current="guides" admin />{/if}
		{#if can(page.data.myRoles, 'courses.review') && !can(page.data.myRoles, 'training.edit')}
			<p class="adm-muted"><a href="/admin/courses/review">Course questions to check</a></p>
		{/if}
		{#if result?.message}<Notice bad={!result.ok}>{result.message}</Notice>{/if}
	{/snippet}
	{#snippet cell(r)}
		<span class="g-row" style:padding-inline-start="calc({r.depth} * 24px)">
			<span>{r.title}</span>
			{#if r.draft === 'never'}<StatusChip
					state="state-draft"
				/>{:else if r.draft === 'changes'}<StatusChip state="state-unpublished" />{/if}
			{#if onDevice.has(r.id)}<StatusChip
					label="Unsaved draft on this device"
					tone="neutral"
				/>{/if}
		</span>
	{/snippet}
	{#snippet actions(r)}
		{#if r.flat}
			{@const flat = r.flat}
			<Menu label="More" items={guideMenu(flat, r.slug)} />
		{:else}
			<form method="POST" action="?/restore" use:enhance={submit}>
				<Button type="submit" name="id" value={r.id} variant="secondary" disabled={busy}>
					Bring back
				</Button>
			</form>
		{/if}
	{/snippet}
	{#snippet empty()}
		{#if view === 'archived'}
			<EmptyState title="Nothing is archived" icon="book">
				Archived guides wait here until you bring them back.
			</EmptyState>
		{:else}
			<EmptyState title="No guides yet" icon="book">
				Start one with New guide and the team will see it under Guides.
			</EmptyState>
		{/if}
	{/snippet}
</ContentList>

<Sheet bind:open={moveOpen} title="Move this guide">
	{#if moving}
		<form id="move-form" method="POST" action="?/move" use:enhance={submit}>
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

<style>
	.g-row {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
</style>
