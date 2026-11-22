<script lang="ts">
	// All the guides as a tree: edit, view, move, archive, and an archived list to bring them
	// back from. Move and archive open a sheet that says what will happen first.
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { Badge, Button, Card, EmptyState, SectionHeader } from '#lib/components/ui/index.js';
	import { areaLabel, AREAS } from '#lib/wiki/types.js';
	import { guideCount, parentChoices, siblingsUnder, type FlatRow } from '#lib/wiki/tree-edit.js';
	import { Sheet } from '#lib/components/ui/index.js';
	import AdminHeader from '../AdminHeader.svelte';
	import { inSentence } from '#lib/wiki/when.js';
	import { fmtAgo } from '../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const result = $derived(form as { ok?: boolean; message?: string } | null);

	const pages = $derived(data.rows.map((r) => r.page));
	const tone = (area: string) => AREAS.find((a) => a.id === area)?.tone ?? 'neutral';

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
	onMount(() => {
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
</script>

<AdminHeader>
	{#snippet actions()}
		<Button href="/admin/wiki/new" icon="plus">New guide</Button>
	{/snippet}
</AdminHeader>

{#if result?.message}
	<p class="banner" class:bad={!result.ok} role={result.ok ? 'status' : 'alert'}>
		{result.message}
	</p>
{/if}

{#if data.rows.length}
	<Card pad="flush" title="All guides" figure={guideCount(data.rows.length)}>
		<ul class="ui-list tree">
			{#each data.rows as row (row.page.id)}
				<li class="row" style:--depth={row.depth}>
					<div class="text">
						<a class="title" href="/admin/wiki/{row.page.id}">{row.page.title}</a>
						<span class="meta">
							{#if row.page.area}<Badge tone={tone(row.page.area)}>
									{areaLabel(row.page.area)}
								</Badge>{/if}
							<span>
								Edited {inSentence(fmtAgo(row.page.updatedAt))} by {row.page.updatedBy}
							</span>
							{#if row.below}<span>{guideCount(row.below)} under it</span>{/if}
						</span>
					</div>
					<div class="acts">
						<Button href="/admin/wiki/{row.page.id}" variant="secondary" icon="list">Edit</Button>
						<Button href="/wiki/{row.page.slug}" variant="quiet" icon="book">View</Button>
						<Button type="button" variant="quiet" onclick={() => openMove(row)}>Move</Button>
						<Button type="button" variant="quiet" onclick={() => openArchive(row)}>Archive</Button>
						<Button href="/admin/wiki/new?parent={row.page.id}" variant="quiet" icon="plus">
							Add under it
						</Button>
					</div>
				</li>
			{/each}
		</ul>
	</Card>
{:else}
	<Card>
		<EmptyState title="No guides yet" icon="book">
			Write the first one and the team will see it under Guides.
			{#snippet action()}
				<Button href="/admin/wiki/new" icon="plus">Write the first guide</Button>
			{/snippet}
		</EmptyState>
	</Card>
{/if}

<section aria-labelledby="archived-h" class="archived">
	<SectionHeader title="Archived guides" level={2} id="archived-h" count={data.archived.length} />
	{#if data.archived.length}
		<Card pad="flush">
			<ul class="ui-list">
				{#each data.archived as p (p.id)}
					<li class="row">
						<div class="text">
							<span class="title plain">{p.title}</span>
							<span class="meta">
								<span>Archived {inSentence(fmtAgo(p.archivedAt ?? ''))}</span>
							</span>
						</div>
						<div class="acts">
							<form method="POST" action="?/restore" use:enhance={submit}>
								<input type="hidden" name="id" value={p.id} />
								<Button type="submit" variant="secondary" disabled={busy}>Bring back</Button>
							</form>
							<Button href="/admin/wiki/{p.id}" variant="quiet">Look at it</Button>
						</div>
					</li>
				{/each}
			</ul>
		</Card>
	{:else}
		<p class="none">Nothing is archived.</p>
	{/if}
</section>

<Sheet bind:open={moveOpen} title="Move this guide">
	{#if moving}
		<form id="move-form" method="POST" action="?/move" use:enhance={submit} class="mv">
			<input type="hidden" name="id" value={moving.page.id} />
			<p class="what">
				Moving "{moving.page.title}"{moving.below
					? `, with ${guideCount(moving.below)} under it`
					: ''}.
			</p>
			<div class="f">
				<label for="mv-parent">Put it under</label>
				<select
					id="mv-parent"
					class="input"
					name="parent"
					bind:value={toParent}
					onchange={parentChanged}
				>
					<option value="">Top level</option>
					{#each parents as p (p.id)}
						<option value={p.id}>{'  '.repeat(p.depth)}{p.title}</option>
					{/each}
				</select>
			</div>
			<div class="f">
				<label for="mv-place">Place</label>
				<select id="mv-place" class="input" name="place" bind:value={place}>
					<option value="first">First</option>
					{#each siblings as s (s.id)}
						<option value="after:{s.id}">After {s.title}</option>
					{/each}
				</select>
			</div>
		</form>
	{/if}
	{#snippet footer()}
		<Button type="submit" form="move-form" disabled={busy}>Move it</Button>
		<Button type="button" variant="secondary" onclick={() => (moveOpen = false)}>Cancel</Button>
	{/snippet}
</Sheet>

<Sheet bind:open={archiveOpen} title="Archive this guide?">
	{#if archiving}
		<form id="archive-form" method="POST" action="?/archive" use:enhance={submit}>
			<input type="hidden" name="id" value={archiving.page.id} />
			<p>
				"{archiving.page.title}" disappears from the team's guides. You can bring it back from
				Archived guides below.
			</p>
			{#if archiving.below}
				<p class="warnp">
					{guideCount(archiving.below)} under it {archiving.below === 1 ? 'goes' : 'go'} too.
				</p>
			{/if}
		</form>
	{/if}
	{#snippet footer()}
		<Button type="submit" form="archive-form" variant="danger" disabled={busy}>Archive it</Button>
		<Button type="button" variant="secondary" onclick={() => (archiveOpen = false)}>Keep it</Button>
	{/snippet}
</Sheet>

<style>
	.banner {
		padding: var(--s-4) var(--s-5);
		border-radius: var(--r-md);
		border-left: 4px solid var(--ok);
		background: var(--okbg);
		font-size: var(--t-base);
	}
	.banner.bad {
		border-color: var(--bad);
		background: var(--badbg);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-4);
		padding: var(--s-3) var(--s-4) var(--s-3) calc(var(--s-4) + var(--depth, 0) * 28px);
	}
	.text {
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
		flex: 1 1 18rem;
	}
	.title {
		font-size: var(--t-md);
		font-weight: 700;
		color: var(--ink);
		text-decoration: none;
		overflow-wrap: anywhere;
	}
	a.title {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
	}
	a.title:hover {
		text-decoration: underline;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.archived {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.none {
		color: var(--ink2);
	}
	.mv {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.what {
		font-weight: 600;
	}
	.f {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.f label {
		font-weight: 700;
	}
	.warnp {
		margin-top: var(--s-3);
		padding: var(--s-3) var(--s-4);
		border-left: 4px solid var(--warn);
		background: var(--warnbg);
		border-radius: var(--r-sm);
		font-weight: 600;
	}
</style>
