<script lang="ts">
	// Public pages: one row per page with where it stands (published, draft changes, planned)
	// and who changed it last, each opening its editor; and the one-time "Copy today's words
	// in", shown only while a page is still missing.
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { Badge, Button, Card } from '#lib/components/ui/index.js';
	import AdminHeader from '../AdminHeader.svelte';
	import { fmtAgo, fmtStamp } from '../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let copying = $state(false);
	let flash = $state<{ text: string; bad: boolean } | null>(null);

	// The result is handled here rather than with update(): the card holding the form goes
	// away once every page is in, and the button must never stay on "Copying them in...".
	const copyIn: SubmitFunction = () => {
		copying = true;
		flash = null;
		return async ({ result }) => {
			try {
				if (result.type === 'success' || result.type === 'failure') {
					const d = result.data as { message?: string } | undefined;
					flash = { text: d?.message ?? 'Done.', bad: result.type === 'failure' };
				} else if (result.type === 'error') {
					flash = { text: 'That did not work. Reload the page and try again.', bad: true };
				}
				await invalidateAll();
			} finally {
				copying = false;
			}
		};
	};

	const statusWords = {
		missing: { label: 'Not copied in yet', tone: 'neutral' },
		draft: { label: 'Draft, not live yet', tone: 'neutral' },
		published: { label: 'Published', tone: 'ok' },
		changes: { label: 'Draft changes not live yet', tone: 'warn' },
		archived: { label: 'Archived', tone: 'neutral' }
	} as const;
</script>

<AdminHeader>
	{#snippet meta()}
		{#if !data.allHere}
			<span class="adm-meta">
				Until a page is copied in, visitors see the words built into the hub.
			</span>
		{/if}
	{/snippet}
</AdminHeader>

{#if data.canSeed}
	<Card pad="lg" label="Copy today's words in">
		<div class="copy">
			<div>
				<h2 class="h3">Copy today's words in</h2>
				<p class="quiet">
					Makes a copy of each page as it is today, word for word, and publishes it. Visitors see no
					change. A page that is already here is never touched.
				</p>
				{#if data.homeNeedsAdmin}
					<p class="quiet">The home page can only be copied in by an admin.</p>
				{/if}
			</div>
			<form method="POST" action="?/seed" use:enhance={copyIn}>
				<Button type="submit" disabled={copying}>
					{copying ? 'Copying them in...' : "Copy today's words in"}
				</Button>
			</form>
		</div>
	</Card>
{/if}
{#if flash}
	<p class="flash" class:bad={flash.bad} role="status">{flash.text}</p>
{/if}

<Card pad="flush" label="The public pages">
	<ul class="rows">
		{#each data.pages as p (p.slug)}
			{@const st = statusWords[p.status === 'published' && p.hasChanges ? 'changes' : p.status]}
			<li>
				<div class="name">
					<h2 class="h3"><a href="/admin/pages/{p.slug}">{p.label}</a></h2>
					<p class="adm-meta">
						{#if p.editedBy && p.editedAt}
							Last edited by {p.editedBy},
							<time datetime={p.editedAt} title={fmtStamp(p.editedAt)}>{fmtAgo(p.editedAt)}</time>.
						{:else}
							Showing the words built into the hub.
						{/if}
					</p>
				</div>
				<div class="badges">
					<Badge tone={st.tone}>{st.label}</Badge>
					{#if p.scheduledWhen}<Badge tone="info">Planned for {p.scheduledWhen}</Badge>{/if}
				</div>
			</li>
		{/each}
	</ul>
</Card>

<style>
	.copy {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-4);
	}
	.copy p {
		margin: var(--s-2) 0 0;
		max-width: 60ch;
	}
	.flash {
		margin: var(--s-4) 0 0;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-md);
		background: var(--okbg);
		color: var(--ok);
		font-weight: 600;
	}
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.rows li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: var(--btn-h);
		padding: var(--s-4) var(--s-5);
		border-top: 1px solid var(--ln);
	}
	.rows li:first-child {
		border-top: 0;
	}
	.name {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
	}
	.name a {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		color: var(--ink);
		text-underline-offset: 4px;
	}
	.flash.bad {
		background: var(--badbg);
		color: var(--badink);
	}
	.badges {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
</style>
