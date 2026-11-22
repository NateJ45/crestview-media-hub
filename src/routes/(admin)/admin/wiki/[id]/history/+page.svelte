<script lang="ts">
	// A guide's saved versions, newest first. "View" shows one as the team would read it and
	// a line diff against the current words; "Restore this version" makes it current again by
	// adding a new version (the old ones stay).
	import { enhance } from '$app/forms';
	import { Badge, Button, Card, SectionHeader, Sheet } from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import WikiBody from '#lib/components/wiki/WikiBody.svelte';
	import { inSentence, savedBy } from '#lib/wiki/when.js';
	import AdminHeader from '../../../AdminHeader.svelte';
	import { fmtAgo } from '../../../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const result = $derived(form as { ok?: boolean; message?: string } | null);

	const exact = new Intl.DateTimeFormat('en-US', {
		dateStyle: 'medium',
		timeStyle: 'short',
		timeZone: 'America/New_York'
	});
	const when = (iso: string) => {
		const d = new Date(iso);
		return Number.isNaN(d.getTime()) ? iso : exact.format(d);
	};
	const rel = (iso: string) => {
		const s = fmtAgo(iso);
		// fmtAgo falls back to a date after two days; the exact date sits beside it anyway.
		return s.charAt(0).toUpperCase() + s.slice(1);
	};

	let restoreRev = $state<number | null>(null);
	let restoreOpen = $state(false);
	let busy = $state(false);
	const restoring = $derived(data.revisions.find((r) => r.id === restoreRev) ?? null);

	const submit = () => {
		busy = true;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
			busy = false;
			restoreOpen = false;
		};
	};
	const words = { add: 'Added', del: 'Removed', same: 'Unchanged' } as const;
</script>

<AdminHeader
	title="History"
	lede="Every save of “{data.page.title}” is kept here. Look at an old version, or put it back."
>
	{#snippet actions()}
		<Button href="/admin/wiki/{data.page.id}" variant="secondary" icon="list">
			Back to editing
		</Button>
	{/snippet}
</AdminHeader>

<a class="back" href="/admin/wiki">
	<span class="flip"><Icon name="arrow-right" size={20} /></span>All guides
</a>

{#if result?.message}
	<p class="banner" class:bad={!result.ok} role={result.ok ? 'status' : 'alert'}>
		{result.message}
	</p>
{/if}

{#if data.viewing}
	{@const v = data.viewing}
	<section id="version" class="view" aria-labelledby="view-h">
		<SectionHeader
			title="The version from {when(v.revision.editedAt)}"
			level={2}
			id="view-h"
			lede="{savedBy(v.revision.editedBy)}{v.revision.note ? `. ${v.revision.note}` : ''}"
		/>
		<Card>
			<h3 class="vt">{v.revision.title}</h3>
			{#if v.revision.summary}<p class="vs">{v.revision.summary}</p>{/if}
			<div class="body">
				<WikiBody doc={v.doc} interactive={false} />
			</div>
		</Card>

		<Card title="What restoring this version would change">
			{#if v.sameAsNow}
				<p>The words are the same as the guide has now.</p>
			{:else}
				<p class="key">
					<span class="k add">
						<b aria-hidden="true">+</b> Added back: in this version, not in the guide now.
					</span>
					<span class="k del">
						<b aria-hidden="true">&minus;</b> Taken out: in the guide now, not in this version.
					</span>
				</p>
				<p class="count">{v.stats.added} added, {v.stats.removed} taken out.</p>
				<div class="diff" role="list">
					{#each v.diff as item, i (i)}
						{#if item.kind === 'skip'}
							<div class="dl skip" role="listitem">
								{item.count} unchanged {item.count === 1 ? 'line' : 'lines'} not shown
							</div>
						{:else}
							<div class="dl {item.kind}" role="listitem">
								<span class="mark" aria-hidden="true">
									{item.kind === 'add' ? '+' : item.kind === 'del' ? '−' : ''}
								</span>
								<span class="visually-hidden">{words[item.kind]}: </span>
								<span class="txt">{item.text || ' '}</span>
							</div>
						{/if}
					{/each}
				</div>
			{/if}
			{#if v.revision.id !== data.currentRevisionId}
				<div class="go">
					<Button
						type="button"
						onclick={() => {
							restoreRev = v.revision.id;
							restoreOpen = true;
						}}
					>
						Restore this version
					</Button>
				</div>
			{/if}
		</Card>
	</section>
{/if}

<Card pad="flush" title="Saved versions" figure="{data.revisions.length} kept">
	<ul class="ui-list">
		{#each data.revisions as r (r.id)}
			{@const current = r.id === data.currentRevisionId}
			{@const open = data.viewing?.revision.id === r.id}
			<li class="row" class:current>
				<div class="text">
					<p class="when">
						<strong>{rel(r.editedAt)}</strong>
						<span class="exact">{when(r.editedAt)}</span>
						{#if current}<Badge tone="info">Current</Badge>{/if}
						{#if open}<Badge>Looking at this one</Badge>{/if}
					</p>
					<p class="who">{savedBy(r.editedBy)}</p>
					{#if r.note}<p class="note">{r.note}</p>{/if}
				</div>
				<div class="acts">
					<Button
						href="?rev={r.id}#version"
						variant="secondary"
						data-sveltekit-noscroll={undefined}
					>
						View
					</Button>
					{#if !current}
						<Button
							type="button"
							variant="quiet"
							onclick={() => {
								restoreRev = r.id;
								restoreOpen = true;
							}}
						>
							Restore this version
						</Button>
					{/if}
				</div>
			</li>
		{/each}
	</ul>
</Card>

<Sheet bind:open={restoreOpen} title="Restore this version?">
	{#if restoring}
		<form id="restore-form" method="POST" action="?/restore" use:enhance={submit}>
			<input type="hidden" name="rev" value={restoring.id} />
			<p>
				The guide goes back to the words it had {inSentence(fmtAgo(restoring.editedAt))}
				({when(restoring.editedAt)}), by {restoring.editedBy}. Where it sits in the list does not
				change.
			</p>
			<p class="safe">
				Nothing is lost. The words it has now stay in this list as a version, so you can go back
				again.
			</p>
		</form>
	{/if}
	{#snippet footer()}
		<Button type="submit" form="restore-form" disabled={busy}>Yes, restore it</Button>
		<Button type="button" variant="secondary" onclick={() => (restoreOpen = false)}>Cancel</Button>
	{/snippet}
</Sheet>

<style>
	.back {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		align-self: flex-start;
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--acc);
		text-decoration: none;
	}
	.back:hover {
		text-decoration: underline;
	}
	.flip {
		display: inline-flex;
		transform: scaleX(-1);
	}
	.banner {
		padding: var(--s-4) var(--s-5);
		border-radius: var(--r-md);
		border-left: 4px solid var(--ok);
		background: var(--okbg);
	}
	.banner.bad {
		border-color: var(--bad);
		background: var(--badbg);
	}
	.view {
		display: flex;
		flex-direction: column;
		gap: var(--gutter);
		scroll-margin-top: var(--s-4);
	}
	.vt {
		font-size: var(--t-lg);
		font-weight: 700;
	}
	.vs {
		color: var(--ink2);
		margin-top: var(--s-2);
	}
	.body {
		margin-top: var(--s-4);
		max-width: 70ch;
		overflow-wrap: anywhere;
	}
	.key {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		margin-bottom: var(--s-3);
	}
	.k b {
		display: inline-grid;
		place-items: center;
		width: 26px;
		height: 26px;
		margin-right: var(--s-2);
		border-radius: 6px;
		font-weight: 800;
	}
	.k.add b {
		background: var(--okbg);
		color: var(--ok);
	}
	.k.del b {
		background: var(--badbg);
		color: var(--badink);
	}
	.count {
		font-weight: 600;
		margin-bottom: var(--s-3);
	}
	.diff {
		border: 1px solid var(--ln);
		border-radius: var(--r-md);
		overflow: hidden;
		font-size: var(--t-sm);
	}
	.dl {
		display: grid;
		grid-template-columns: 32px minmax(0, 1fr);
		padding: 4px var(--s-3) 4px 0;
		line-height: 1.45;
	}
	.dl + .dl {
		border-top: 1px solid var(--ln);
	}
	.dl .mark {
		text-align: center;
		font-weight: 800;
	}
	.dl .txt {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.dl.add {
		background: var(--okbg);
		color: var(--ink);
	}
	.dl.add .mark {
		color: var(--ok);
	}
	.dl.del {
		background: var(--badbg);
		color: var(--ink);
	}
	.dl.del .mark {
		color: var(--badink);
	}
	.dl.del .txt {
		text-decoration: line-through;
		text-decoration-thickness: 1px;
	}
	.dl.skip {
		display: block;
		padding: 6px var(--s-3);
		background: var(--sf2);
		color: var(--ink2);
		font-style: italic;
	}
	.go {
		margin-top: var(--s-4);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3) var(--s-4);
		padding: var(--s-4);
		border-left: 6px solid transparent;
	}
	.row.current {
		border-left-color: var(--sky);
		background: var(--skybg);
	}
	.text {
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
		flex: 1 1 18rem;
	}
	.when {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		font-size: var(--t-md);
	}
	.exact,
	.who {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.note {
		font-size: var(--t-base);
		overflow-wrap: anywhere;
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.safe {
		margin-top: var(--s-3);
		color: var(--ink2);
	}
</style>
