<script lang="ts">
	// Team news for coordinators and editors: start one with a title, then every item as a
	// wide row (title, who it is for, pinned, state, last edited), newest change first.
	// Archived items sit in their own list and can be opened and brought back.
	import { enhance } from '$app/forms';
	import { Badge, Button, Card, EmptyState, Field } from '#lib/components/ui/index.js';
	import AdminHeader from '../AdminHeader.svelte';
	import { fmtAgo, fmtDay, fmtStamp } from '../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let title = $state('');
	let starting = $state(false);
	let showArchived = $state(false);

	const stateWords = {
		live: { label: 'Live', tone: 'ok' },
		changes: { label: 'Unpublished changes', tone: 'warn' },
		draft: { label: 'Draft, not live yet', tone: 'neutral' },
		archived: { label: 'Archived', tone: 'neutral' }
	} as const;
</script>

<AdminHeader>
	{#snippet meta()}
		<span class="adm-meta">
			Published news shows on My Sundays and Team news. Pinned items also go in the Wednesday email
			once the short emails are switched on.
		</span>
	{/snippet}
</AdminHeader>

<div class="adm-gap">
	<Card pad="lg" title="Write a new one">
		<form
			method="POST"
			action="?/start"
			class="start"
			use:enhance={() => {
				starting = true;
				return async ({ update }) => {
					await update({ reset: false });
					starting = false;
				};
			}}
		>
			<Field
				label="What is it about?"
				id="news-title"
				name="title"
				bind:value={title}
				hint="A short title, like: New microphones in the Middle Sanctuary"
				error={form?.message ?? null}
			/>
			<Button type="submit" disabled={starting}>
				{starting ? 'Starting...' : 'Start writing'}
			</Button>
		</form>
	</Card>

	<Card pad="flush" title="All team news" figure={data.items.length}>
		{#if data.items.length}
			<ul class="rows">
				{#each data.items as n (n.slug)}
					{@const st = stateWords[n.state]}
					<li>
						<a href="/admin/news/{n.slug}" class="row">
							<span class="when">
								{#if n.publishedAt}
									<time datetime={n.publishedAt}>{fmtStamp(n.publishedAt)}</time>
								{:else}
									Not sent out
								{/if}
							</span>
							<span class="main">
								<strong class="t">{n.title}</strong>
								<span class="tags">
									<Badge tone={st.tone}>{st.label}</Badge>
									{#if n.pinned && n.pinUntil}<Badge tone="info">
											Pinned to {fmtDay(n.pinUntil)}
										</Badge>{/if}
									<span class="adm-meta">{n.audience}.</span>
									<span class="adm-meta">
										Last edited by {n.editedBy},
										<time datetime={n.editedAt} title={fmtStamp(n.editedAt)}>
											{fmtAgo(n.editedAt)}
										</time>.
									</span>
								</span>
							</span>
							<span class="go" aria-hidden="true">Edit</span>
						</a>
					</li>
				{/each}
			</ul>
		{:else}
			<EmptyState title="No team news yet" icon="mail">
				<p>Write the first one above. It stays a draft until you publish it.</p>
			</EmptyState>
		{/if}
	</Card>

	{#if data.archived.length}
		<Card pad="flush" title="Archived" figure={data.archived.length}>
			{#snippet action()}
				<Button
					type="button"
					variant="quiet"
					onclick={() => (showArchived = !showArchived)}
					aria-expanded={showArchived}
				>
					{showArchived ? 'Hide' : 'Show'}
				</Button>
			{/snippet}
			{#if showArchived}
				<ul class="rows">
					{#each data.archived as n (n.slug)}
						<li>
							<a href="/admin/news/{n.slug}" class="row">
								<span class="when">Archived</span>
								<span class="main"><strong class="t">{n.title}</strong></span>
								<span class="go" aria-hidden="true">Open</span>
							</a>
						</li>
					{/each}
				</ul>
			{/if}
		</Card>
	{/if}
</div>

<style>
	.start {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--s-4);
	}
	.start :global(.field) {
		flex: 1 1 320px;
	}
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.rows li + li {
		border-top: 1px solid var(--ln);
	}
	.row {
		display: grid;
		grid-template-columns: 10rem 1fr auto;
		gap: var(--s-4);
		align-items: center;
		min-height: 64px;
		padding: var(--s-4) var(--s-5);
		color: var(--ink);
		text-decoration: none;
		transition: background-color var(--dur-1) ease;
	}
	.row:hover {
		background: var(--sf2);
	}
	.row:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.when {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.main {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		min-width: 0;
	}
	.t {
		font-size: 1.125rem;
		overflow-wrap: anywhere;
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
	}
	.go {
		color: var(--acc);
		font-weight: 600;
	}
	@media (max-width: 640px) {
		.row {
			grid-template-columns: 1fr auto;
		}
		.when {
			grid-column: 1 / -1;
		}
	}
</style>
