<script lang="ts">
	import { untrack } from 'svelte';
	// The media library as an asset manager: one row of counted filters and a search that answers
	// as you type (both picked here in the browser from the whole library the load sent, with the
	// address kept in step: admin-views.ts), a dense grid of tiles (PictureGrid)
	// with a worded state each, and ONE way in, "Add pictures or videos" (the drop panel,
	// BulkUpload; files dragged onto the page open it). "Add one with its details" and "Show what
	// I added today" are in the header's menu. A picture opens its own page.
	//
	// Selecting (wave 2.6, docs/DESIGN.md "Bulk selection"): ticks on the tiles, the shared BulkBar,
	// "Archive 3 pictures" behind a ConfirmSheet with a ten second Undo toast, and "Set release and
	// approver" for the pictures of one upload batch (the ones you added today, `?batch=today`).
	import { deserialize } from '$app/forms';
	import { goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { mediaPick, mediaShown } from '#lib/admin-views.js';
	import {
		BulkBar,
		Button,
		Chip,
		ChipRow,
		ConfirmSheet,
		EmptyState,
		Field,
		Menu,
		Sheet,
		StatusChip,
		Toolbar,
		StatusKey
	} from '#lib/components/ui/index.js';
	import { MEDIA_KEY } from '#lib/status-keys.js';
	import { toast } from '#lib/toast.svelte.js';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import PictureGrid from '#lib/components/content/PictureGrid.svelte';
	import MediaUpload from '#lib/components/content/MediaUpload.svelte';
	import BulkUpload from '#lib/components/content/BulkUpload.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const FILTERS = [
		{ value: 'all', label: 'All' },
		{ value: 'ready', label: 'Ready for public pages' },
		{ value: 'needs-release', label: 'Needs a release' },
		{ value: 'needs-details', label: 'Needs details' },
		{ value: 'archived', label: 'Archived' }
	] as const;

	// The filter, the search and "what I added today" as the address has them.
	const pick = $derived(mediaPick(page.url.searchParams));
	let q = $state('');
	// The box follows the address (a link, Back), but never while it only lags the typing.
	$effect.pre(() => {
		const asked = pick.q;
		untrack(() => {
			if (asked.trim() !== q.trim()) q = asked;
		});
	});
	// What shows: filtered here as each letter is typed, no request.
	const items = $derived(mediaShown(data.items, { ...pick, q }));
	let adding = $state(false);
	let bulk = $state(false);

	const address = (show: string, query = q, batch = pick.batch) => {
		const p = new URLSearchParams();
		if (show !== 'all') p.set('show', show);
		if (query.trim()) p.set('q', query.trim());
		if (batch) p.set('batch', 'today');
		return `/admin/media${p.size ? `?${p}` : ''}`;
	};
	const go = (show: string, query = q, batch = pick.batch) =>
		goto(address(show, query, batch), { replace: true, reset: false });
	// The list answers each letter at once; the address catches up a moment after the typing stops.
	let wait: ReturnType<typeof setTimeout> | undefined;
	const typed = () => {
		clearTimeout(wait);
		wait = setTimeout(() => go(pick.filter), 300);
	};
	/** Files dragged over the page open the drop panel, so they have somewhere to land. */
	const dragged = (e: DragEvent) => {
		if (e.dataTransfer?.types.includes('Files')) bulk = true;
	};

	const tiles = $derived(
		items.map((m) => ({
			...m,
			href: `/admin/media/${m.id}${pick.batch ? '?batch=today' : ''}`,
			tag: m.kind === 'video' ? length(m.duration) : undefined
		}))
	);
	const length = (s: number | null) =>
		s == null ? '' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
	const byId = $derived(new Map(items.map((m) => [m.id, m])));
	// Selection. `selecting` is a phone's select mode (the toolbar button); ticks on tiles otherwise.
	let selected = $state<string[]>([]);
	let selecting = $state(false);
	let confirming = $state(false);
	let releasing = $state(false);
	let working = $state(false);
	let releaseBy = $state('');
	let releaseOn = $state(false);
	let problem = $state('');
	// A different list (filter, search, batch) empties the selection: ticks never carry over.
	$effect.pre(() => {
		const ids = new Set(items.map((m) => m.id));
		untrack(() => {
			if (selected.some((id) => !ids.has(id))) selected = selected.filter((id) => ids.has(id));
		});
	});
	const picked = $derived(items.filter((m) => selected.includes(m.id)));
	const n = $derived(selected.length);
	const pictures = (k: number) => `${k} ${k === 1 ? 'picture' : 'pictures'}`;
	const outside = $derived(picked.filter((m) => !m.inBatch).length);

	/** POST a bulk action (no page change), answering what the server sent back. */
	async function send(action: string, ids: string[], extra: Record<string, string> = {}) {
		const body = new FormData();
		for (const id of ids) body.append('id', id);
		for (const [k, v] of Object.entries(extra)) body.append(k, v);
		const res = await fetch(`?/${action}`, {
			method: 'POST',
			body,
			headers: { 'x-sveltekit-action': 'true' }
		});
		const out = deserialize(await res.text());
		await invalidateAll();
		return out;
	}

	async function archive() {
		const ids = [...selected];
		working = true;
		try {
			const out = await send('archiveMany', ids);
			if (out.type !== 'success') {
				confirming = false;
				return toast.show({ message: 'That could not be archived. Try again.', tone: 'error' });
			}
			const done = ((out.data as { archived?: string[] })?.archived ?? []) as string[];
			confirming = false;
			selected = [];
			if (!done.length) return toast.show({ message: 'Nothing to archive.', tone: 'info' });
			toast.show({
				message: `Archived ${pictures(done.length)}.`,
				tone: 'ok',
				duration: 10000,
				undo: async () => {
					const back = await send('unarchiveMany', done);
					if (back.type !== 'success')
						throw new Error('Those could not be brought back. Try again.');
				}
			});
		} finally {
			working = false;
		}
	}

	async function bringBack() {
		const ids = [...selected];
		const out = await send('unarchiveMany', ids);
		if (out.type !== 'success')
			return toast.show({ message: 'Those could not be brought back. Try again.', tone: 'error' });
		selected = [];
		toast.show({ message: `Brought back ${pictures(ids.length)}.`, tone: 'ok' });
	}

	function openRelease() {
		problem = outside
			? 'Only pictures you added today can be set together. Use "Show what needs details" to pick from today\u2019s batch.'
			: '';
		if (outside) return toast.show({ message: problem, tone: 'info' });
		releaseBy = '';
		releaseOn = false;
		releasing = true;
	}

	async function setRelease() {
		if (!releaseOn || !releaseBy.trim()) {
			problem = releaseOn
				? 'Say who approved the photo release.'
				: 'Tick that a release is on file.';
			return;
		}
		working = true;
		problem = '';
		try {
			const out = await send('setRelease', [...selected], { releaseBy: releaseBy.trim() });
			if (out.type === 'success') {
				const d = out.data as { released?: string };
				releasing = false;
				selected = [];
				toast.show({ message: `${d.released ?? 'Done'}.`, tone: 'ok' });
			} else {
				problem =
					(out.type === 'failure' && (out.data as { problem?: string })?.problem) ||
					'That could not be saved. Try again.';
			}
		} finally {
			working = false;
		}
	}

	const archivedView = $derived(pick.filter === 'archived');
	const barActions = $derived(
		archivedView
			? [{ label: `Bring back ${pictures(n)}`, onselect: bringBack }]
			: [
					{
						label: `Archive ${pictures(n)}`,
						onselect: () => (confirming = true),
						confirm: true
					},
					{ label: 'Set release and approver', onselect: openRelease }
				]
	);

	// A tile's menu: the bulk bar's own two actions for that one picture (it becomes the
	// selection, then the same confirm sheet or release sheet opens).
	const tileActions = (t: { id: string }) =>
		archivedView
			? []
			: [
					[
						{
							label: 'Archive this picture',
							icon: 'archive' as const,
							onselect: () => {
								selected = [t.id];
								confirming = true;
							}
						},
						{
							label: 'Set release and approver',
							icon: 'check' as const,
							onselect: () => {
								selected = [t.id];
								openRelease();
							}
						}
					]
				];
	const filtered = $derived(!!q.trim() || pick.filter !== 'all' || pick.batch);
	const status = $derived(
		filtered
			? `Showing ${items.length} of ${archivedView ? data.counts.archived : data.counts.all}.`
			: `${data.counts.all} in the library, ${data.counts.ready} ready for public pages.`
	);
	const headMenu = $derived([
		{ label: 'Add one with its details', onselect: () => (adding = true) },
		pick.batch
			? { label: 'Show everything', href: address(pick.filter, q, false) }
			: { label: 'Show what I added today', href: address(pick.filter, q, true) }
	]);
</script>

<svelte:window ondragenter={dragged} />

<ContentHeader {status}>
	{#snippet primary()}
		<Button icon="plus" onclick={() => (bulk = true)}>Add pictures or videos</Button>
		<Menu items={headMenu} label="Actions" />
	{/snippet}
</ContentHeader>

{#if bulk}
	<BulkUpload
		shoots={data.shoots.choices}
		pickedShoot={data.shoots.picked}
		onShowDetails={() => {
			bulk = false;
			go('needs-details', '', true);
		}}
		onclose={() => (bulk = false)}
	/>
{/if}

<Toolbar tour="list-tools" label="Filter the library">
	{#snippet start()}
		<ChipRow label="Which pictures" kind="filter">
			{#each FILTERS as f (f.value)}
				<Chip
					label={f.label}
					count={data.counts[f.value]}
					selected={pick.filter === f.value}
					href={address(f.value)}
					replace
				/>
			{/each}
		</ChipRow>
	{/snippet}
	{#snippet search()}
		<form
			class="find"
			role="search"
			onsubmit={(e) => {
				e.preventDefault();
				clearTimeout(wait);
				go(pick.filter);
			}}
		>
			<Field
				label="Search the library"
				hideLabel
				id="media-search"
				type="search"
				icon="search"
				placeholder="Search descriptions and captions"
				autocomplete="off"
				bind:value={q}
				oninput={typed}
			/>
		</form>
	{/snippet}
	{#snippet trail()}
		{#if tiles.length}
			<span class="selectbtn">
				<Button
					variant="secondary"
					onclick={() => (selecting = !selecting)}
					aria-pressed={selecting}
				>
					{selecting ? 'Done' : 'Select'}
				</Button>
			</span>
		{/if}
	{/snippet}
</Toolbar>

{#if pick.batch}
	<Notice>
		Only what you added today.
		<a href={address(pick.filter, q, false)}>Show everything</a>
	</Notice>
{/if}

{#if tiles.length}
	<StatusKey items={MEDIA_KEY} />
	<PictureGrid items={tiles} selectable bind:selected bind:selecting tilemenu={tileActions}>
		{#snippet chip(t)}
			{@const m = byId.get(t.id)!}
			<StatusChip
				variant="text"
				short
				state={m.archived
					? 'state-archived'
					: m.held
						? 'state-held'
						: m.ready
							? 'state-release-on-file'
							: m.noAlt
								? 'state-needs-details'
								: 'state-needs-release'}
			/>
		{/snippet}
		{#snippet facts(t)}
			{@const m = byId.get(t.id)!}
			{m.usedOn.length ? `Used on ${m.usedOn.join(', ')}` : 'Not used yet'}
		{/snippet}
	</PictureGrid>
{:else if filtered}
	<EmptyState
		kind="filtered"
		icon="search"
		title={q.trim() ? `Nothing matches "${q.trim()}"` : 'Nothing here'}
		onclear={() => {
			q = '';
			go('all', '', false);
		}}
	>
		{q.trim()
			? 'Try fewer words, or look in another group.'
			: pick.filter === 'archived'
				? 'Nothing has been archived.'
				: pick.batch
					? 'You have not added anything today.'
					: 'No picture or video is in this group right now.'}
	</EmptyState>
{:else}
	<EmptyState kind="first" icon="image" title="The library is empty">
		Pictures and videos for the public pages live here. Add some, then give each a description and a
		photo release.
		{#snippet action()}
			<Button icon="plus" onclick={() => (bulk = true)}>Add pictures or videos</Button>
		{/snippet}
	</EmptyState>
{/if}

<BulkBar
	count={n}
	noun="picture"
	actions={barActions}
	total={items.length}
	onselectall={() => (selected = items.map((m) => m.id))}
	onclear={() => {
		selected = [];
		selecting = false;
	}}
/>

<ConfirmSheet
	bind:open={confirming}
	title="Archive {pictures(n)}"
	body="They leave the library and public pages. Nothing is deleted."
	confirmLabel="Archive {pictures(n)}"
	busy={working}
	onconfirm={archive}
/>

<Sheet bind:open={releasing} title="Set release and approver" dirty={releaseOn || !!releaseBy}>
	<p>
		For {pictures(n)} you added today. Held pictures are left as they are, and nothing goes on a public
		page until it is described too.
	</p>
	{#if problem}<Notice bad>{problem}</Notice>{/if}
	<Field
		type="checkbox"
		id="bulk-release"
		label="A photo release is on file for everyone who can be recognised"
		bind:checked={releaseOn}
	/>
	{#if releaseOn}
		<Field id="bulk-by" label="Who approved it" bind:value={releaseBy} maxlength={80} />
	{/if}
	{#snippet footer()}
		<Button variant="secondary" onclick={() => (releasing = false)}>Cancel</Button>
		<Button busy={working} onclick={setRelease}>Set for {pictures(n)}</Button>
	{/snippet}
</Sheet>

<Sheet
	bind:open={adding}
	title="Add one with its details"
	subtitle="For a single picture or video you can describe now."
	side="right"
	size="tall"
>
	<MediaUpload posterChoices={data.posterChoices} onDone={() => (adding = false)} />
</Sheet>

<style>
	.find {
		max-width: var(--measure-form-min);
		margin-left: auto;
	}
	/* Phones start selecting from this button; from 720px the ticks show on hover and focus. */
	@media (min-width: 720px) {
		.selectbtn {
			display: none;
		}
	}
</style>
