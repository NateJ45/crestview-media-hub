<script lang="ts">
	// The First Sunday pack's editing screen (DESIGN.md "How to add a new editable thing"): a
	// field per part, "More to know" in the shared editor, Save with "What did you change?",
	// Preview beside Publish, and the history with Bring back.
	import { enhance } from '$app/forms';
	import { Button, Card, Field } from '../ui/index.js';
	import PackParts from '../team/PackParts.svelte';
	import { BlockEditor, SaveSheet, useUnsavedGuard } from '#lib/editor/index.js';
	import { PACK_PARTS, PART_MAX, type PackPart, type PackTeam } from '#lib/first-sunday.js';
	import { rise } from '#lib/motion.js';

	let {
		team,
		doc,
		revisions
	}: {
		team: PackTeam;
		doc: {
			title: string;
			body: string;
			parts: Record<PackPart, string>;
			status: string;
			hasChanges: boolean;
			updatedAt: string;
			publishedAt: string | null;
			publishedBy: string | null;
		};
		revisions: { id: number; action: string; note: string; by: string; at: string }[];
	} = $props();

	let title = $state('');
	let body = $state('');
	let parts = $state({} as Record<PackPart, string>);
	let opened = $state('');
	$effect.pre(() => {
		if (opened === doc.updatedAt) return;
		opened = doc.updatedAt;
		title = doc.title;
		body = doc.body;
		parts = { ...doc.parts };
	});
	const dirty = $derived(
		title !== doc.title ||
			body !== doc.body ||
			PACK_PARTS.some((p) => parts[p.id] !== doc.parts[p.id])
	);
	const guard = useUnsavedGuard(() => dirty);

	let saveOpen = $state(false);
	let note = $state('');
	let busy = $state(false);
	let preview = $state(false);

	const submit = () => {
		busy = true;
		return async ({
			result,
			update
		}: {
			result: { type: string };
			update: (o?: { reset?: boolean }) => Promise<void>;
		}) => {
			if (result.type === 'success') {
				saveOpen = false;
				note = '';
				guard.allowLeaving();
			}
			await update({ reset: false });
			busy = false;
		};
	};
	const when = (at: string) =>
		new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
</script>

<svelte:window onbeforeunload={guard.onUnload} />

<div class="dash">
	<form class="s-8 m-12 stack" method="POST" action="?/save&team={team}" use:enhance={submit}>
		<input type="hidden" name="team" value={team} />
		<input type="hidden" name="body" value={body} />
		<input type="hidden" name="updatedAt" value={doc.updatedAt} />
		<Card title="The pack">
			<Field id="pack-title" label="Title" name="title" bind:value={title} maxlength={120} />
			<div class="fields">
				{#each PACK_PARTS as p (p.id)}
					<Field
						type="textarea"
						rows={5}
						id="part-{p.id}"
						name={p.id}
						label={p.label}
						bind:value={parts[p.id]}
						maxlength={PART_MAX}
					/>
				{/each}
			</div>
		</Card>
		<Card title="More to know (optional)">
			<BlockEditor
				bind:value={body}
				blocks={['bold', 'italic', 'link', 'bullets', 'tip', 'note', 'undo', 'redo']}
			/>
		</Card>
		<div class="cluster">
			<Button
				type="button"
				size="lg"
				icon="check"
				disabled={busy || !dirty}
				onclick={() => (saveOpen = true)}
			>
				Save
			</Button>
			<Button type="button" variant="secondary" onclick={() => (preview = !preview)}>
				{preview ? 'Hide preview' : 'Preview the saved copy'}
			</Button>
		</div>
		<SaveSheet bind:open={saveOpen} bind:note submitting={busy} />
	</form>

	<div class="s-4 m-12 stack">
		<Card title="Publish">
			<p class="adm-muted">
				{doc.publishedAt
					? `Live since ${when(doc.publishedAt)}, published by ${doc.publishedBy}.`
					: 'Newcomers see the starting wording until this is published.'}
			</p>
			<form method="POST" action="?/publish&team={team}" use:enhance={submit}>
				<input type="hidden" name="team" value={team} />
				<Button
					type="submit"
					size="lg"
					full
					disabled={busy || dirty || (doc.status === 'published' && !doc.hasChanges)}
				>
					Publish
				</Button>
			</form>
			{#if dirty}<p class="adm-muted">Save your changes first.</p>{/if}
			<Button variant="quiet" href="/my/first-sunday?team={team}">See what is live</Button>
		</Card>
		<Card title="History">
			<ol class="hist">
				{#each revisions as r (r.id)}
					<li>
						<span><strong>{r.by}</strong>, {when(r.at)}: {r.note || r.action}</span>
						{#if r.action !== 'publish'}
							<form method="POST" action="?/restore&team={team}" use:enhance={submit}>
								<input type="hidden" name="team" value={team} />
								<input type="hidden" name="revision" value={r.id} />
								<Button type="submit" variant="quiet" disabled={busy}>Bring back</Button>
							</form>
						{/if}
					</li>
				{/each}
			</ol>
		</Card>
	</div>

	{#if preview}
		<div class="s-12 stack" in:rise>
			<h2>Preview of the saved copy: {doc.title}</h2>
			<PackParts parts={doc.parts} body={doc.body} />
		</div>
	{/if}
</div>

<style>
	.fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
		gap: var(--s-3);
	}
	.fields > :global(*) {
		min-width: 0;
	}
	.hist {
		display: grid;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--t-sm);
	}
	.hist li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
	}
	h2 {
		margin: 0;
		font-size: var(--t-lg);
	}
</style>
