<script lang="ts">
	// The First Sunday pack's editing screen (DESIGN.md "How to add a new editable thing"): a
	// field per part, "More to know" in the shared editor, Save with "What did you change?",
	// Preview beside Publish, and the history with Bring back.
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { Button, Card, Field } from '../ui/index.js';
	import PackParts from '../team/PackParts.svelte';
	import { BlockEditor, SaveSheet, useUnsavedGuard } from '#lib/editor/index.js';
	import { PACK_PARTS, PART_MAX, type PackPart, type PackTeam } from '#lib/first-sunday.js';
	import { rise } from '#lib/motion.js';
	import EditorBar from '../content/EditorBar.svelte';
	import { barActions, docState, revisionWords } from '#lib/editor/doc-state.js';
	import { toast } from '#lib/toast.svelte.js';
	import { fmtAgo } from '../../../routes/(admin)/admin/format.js';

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
			updatedBy: string;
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

	const dstate = $derived(
		docState({
			doc: {
				status: doc.status === 'published' ? 'published' : 'draft',
				hasChanges: doc.hasChanges
			},
			dirty,
			hasBuiltIn: true
		})
	);
	const acts = $derived(barActions(dstate.key, { canPublish: true, hasPreview: true }));
	let previewEl = $state<HTMLElement>();
	async function openPreview() {
		preview = true;
		await tick();
		previewEl?.scrollIntoView({
			behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
			block: 'start'
		});
	}
	const menu = $derived(revisions.length ? [{ label: 'History', href: '#history' }] : []);

	// Publish with unsaved words saves them first, then publishes what was saved.
	let publishAfter = $state(false);
	const submitById = (id: string) =>
		(document.getElementById(id) as HTMLFormElement).requestSubmit();
	const openSave = (live: boolean) => {
		publishAfter = live;
		saveOpen = true;
	};

	const submit: SubmitFunction = ({ action, cancel }) => {
		// A restore would replace the typed words, so it waits until they are saved or undone.
		if (dirty && action.search.startsWith('?/restore')) {
			cancel();
			toast.show({ message: 'Save or undo your changes first.', tone: 'info' });
			return;
		}
		busy = true;
		const chain = publishAfter && action.search.startsWith('?/save');
		return async ({ result, update }) => {
			let ok = false;
			if (result.type === 'success') {
				ok = true;
				saveOpen = false;
				note = '';
				toast.show({
					message: (result.data as { message?: string } | undefined)?.message ?? 'Done.',
					tone: 'ok'
				});
			}
			await update({ reset: false });
			busy = false;
			if (chain) {
				publishAfter = false;
				if (ok) submitById('pub-form');
			}
		};
	};
	const when = (at: string) =>
		new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
</script>

<svelte:window onbeforeunload={guard.onUnload} />

<EditorBar
	state={dstate}
	actions={acts}
	saved="Last edited by {doc.updatedBy}, {fmtAgo(doc.updatedAt)}"
	onSaveDraft={() => openSave(false)}
	onPublish={() => (dirty ? openSave(true) : submitById('pub-form'))}
	preview={{ onclick: openPreview }}
	{menu}
	{busy}
/>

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
		<SaveSheet
			bind:open={saveOpen}
			bind:note
			submitting={busy}
			kind="pack"
			submitLabel={publishAfter ? 'Publish' : 'Save the draft'}
		/>
	</form>

	<div class="s-4 m-12 stack">
		<form id="pub-form" method="POST" action="?/publish&team={team}" use:enhance={submit} hidden>
			<input type="hidden" name="team" value={team} />
		</form>
		<Card title="Live now">
			<p class="adm-muted">
				{doc.publishedAt
					? `Live since ${when(doc.publishedAt)}, published by ${doc.publishedBy}.`
					: 'Newcomers see the starting wording until this is published.'}
			</p>
			<Button variant="quiet" href="/my/first-sunday?team={team}">See what is live</Button>
		</Card>
		<div id="history">
			<Card title="History">
				<ol class="hist">
					{#each revisions as r (r.id)}
						<li>
							<span><strong>{r.by}</strong>, {when(r.at)}: {revisionWords(r)}</span>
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
	</div>

	{#if preview}
		<div class="s-12 stack" in:rise bind:this={previewEl}>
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
