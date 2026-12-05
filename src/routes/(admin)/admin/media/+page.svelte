<script lang="ts">
	import { untrack } from 'svelte';
	// The media library as the picture variant of the list template: search, a filter by
	// release, a grid of tiles with a worded release chip, and "Add a picture or video"
	// (MediaUpload in a sheet). Video tiles show their poster and a preview (PictureGrid). A picture opens its own page. Search and filter ask the server (the address).
	//
	// Selecting (wave 2.6, docs/DESIGN.md "Bulk selection"): ticks on the tiles, the shared BulkBar,
	// "Archive 3 pictures" behind a ConfirmSheet with a ten second Undo toast, and "Set release and
	// approver" for the pictures of one upload batch (the ones you added today, `?batch=today`).
	import { deserialize } from '$app/forms';
	import { goto, invalidateAll } from '$app/navigation';
	import {
		BulkBar,
		Button,
		ConfirmSheet,
		EmptyState,
		Field,
		Sheet,
		StatusChip
	} from '#lib/components/ui/index.js';
	import { toast } from '#lib/toast.svelte.js';
	import ContentList from '#lib/components/content/ContentList.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import PictureGrid from '#lib/components/content/PictureGrid.svelte';
	import { fmtAgo } from '../format.js';
	import MediaUpload from './MediaUpload.svelte';
	import BulkUpload from '#lib/components/content/BulkUpload.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const FILTERS = [
		{ value: 'all', label: 'All' },
		{ value: 'ready', label: 'Ready for public pages' },
		{ value: 'needs-release', label: 'Needs a release' },
		{ value: 'needs-details', label: 'Needs details' },
		{ value: 'archived', label: 'Archived' }
	];

	let q = $state('');
	$effect.pre(() => {
		q = data.q;
	});
	let view = $state('all');
	$effect.pre(() => {
		view = data.filter;
	});
	let adding = $state(false);
	let bulk = $state(false);

	const go = (show: string, query = q, batch = data.batch) => {
		const p = new URLSearchParams();
		if (show !== 'all') p.set('show', show);
		if (query.trim()) p.set('q', query.trim());
		if (batch) p.set('batch', 'today');
		goto(`/admin/media${p.size ? `?${p}` : ''}`, { replaceState: true });
	};

	const tiles = $derived(
		data.items.map((m) => ({ ...m, href: `/admin/media/${m.id}`, image: m.image, video: m.video }))
	);
	const length = (s: number | null) =>
		s == null ? '' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
	const byId = $derived(new Map(data.items.map((m) => [m.id, m])));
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
		const ids = new Set(data.items.map((m) => m.id));
		untrack(() => {
			if (selected.some((id) => !ids.has(id))) selected = selected.filter((id) => ids.has(id));
		});
	});
	const picked = $derived(data.items.filter((m) => selected.includes(m.id)));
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

	const archivedView = $derived(data.filter === 'archived');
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

	const status = $derived(
		`${data.items.length} ${data.items.length === 1 ? 'item' : 'items'}${data.q ? ` matching "${data.q}"` : ''}`
	);
</script>

<ContentList
	{status}
	searchLabel="Search descriptions and captions"
	searchHint="Words in a description"
	bind:query={q}
	onsearch={() => go(data.filter)}
	views={FILTERS}
	bind:view
	onview={(v) => go(v)}
	viewLegend="Which pictures"
>
	{#snippet primary()}
		<Button icon="plus" onclick={() => (adding = true)}>Add a picture or video</Button>
		<Button variant="secondary" icon="plus" onclick={() => (bulk = true)}>Add many at once</Button>
	{/snippet}
	{#snippet start()}
		{#if tiles.length}
			<span class="selectbtn">
				<Button
					variant="secondary"
					size="sm"
					onclick={() => (selecting = !selecting)}
					aria-pressed={selecting}
				>
					{selecting ? 'Done' : 'Select'}
				</Button>
			</span>
		{/if}
	{/snippet}
	{#snippet before()}
		{#if data.batch}
			<Notice>
				Showing what you added today.
				<a href="/admin/media{data.filter !== 'all' ? `?show=${data.filter}` : ''}">
					Back to everything
				</a>
			</Notice>
		{/if}
		{#if bulk}<BulkUpload
				shoots={data.shoots.choices}
				pickedShoot={data.shoots.picked}
				onShowDetails={() => go('needs-details', q, true)}
			/>{/if}
	{/snippet}
	{#snippet grid()}
		{#if tiles.length}
			<PictureGrid items={tiles} selectable bind:selected bind:selecting tilemenu={tileActions}>
				{#snippet chip(t)}
					{@const m = byId.get(t.id)!}
					{#if m.archived}
						<StatusChip state="state-archived" />
					{:else if m.held}
						<StatusChip state="state-held" />
					{:else if m.ready}
						<StatusChip state="state-release-on-file" />
					{:else if m.noAlt}
						<StatusChip state="state-needs-details" />
					{:else}
						<StatusChip state="state-needs-release" />
					{/if}
				{/snippet}
				{#snippet facts(t)}
					{@const m = byId.get(t.id)!}
					{#if m.kind === 'video'}<span>Video, {length(m.duration)}</span>{/if}
					<span>{m.usedOn.length ? `Used on: ${m.usedOn.join(', ')}` : 'Not used yet'}</span>
					<span>Changed {fmtAgo(m.updatedAt)} by {m.updatedBy}</span>
				{/snippet}
			</PictureGrid>
		{:else}
			<EmptyState title={data.q ? 'Nothing matches that search' : 'Nothing here yet'}>
				{data.q
					? 'Try fewer words, or show everything.'
					: 'Add a picture or video to start the library.'}
			</EmptyState>
		{/if}
	{/snippet}
</ContentList>

<BulkBar
	count={n}
	noun="picture"
	actions={barActions}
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

<Sheet bind:open={adding} title="Add to the library" side="right">
	<MediaUpload posterChoices={data.posterChoices} onDone={() => (adding = false)} />
</Sheet>

<style>
	/* Phones start selecting from this button; from 720px the ticks show on hover and focus. */
	@media (min-width: 720px) {
		.selectbtn {
			display: none;
		}
	}
</style>
