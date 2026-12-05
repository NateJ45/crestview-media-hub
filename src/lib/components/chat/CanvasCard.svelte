<script lang="ts">
	// A room's canvas (build E, DESIGN.md "Chat", "Canvas"): one pinned page of Markdown under the
	// room header. The pill opens it in a sheet; it is drawn from the parsed Markdown with the
	// guides' own renderer (`BlockBody`, Svelte elements, never {@html}), read-only, so nothing in
	// it is ticked or saved. People who look after the room (`chat.moderate`) can write it, change
	// it or take it down; a save sends the version it started from, and a page someone else changed
	// meanwhile is refused instead of overwritten. The room's own door decides who sees any of this
	// (/my/chat/hub), so a person who cannot open the room never reaches the canvas.
	import { CANVAS_BODY_MAX, CANVAS_TITLE_MAX } from '#lib/chat-hub.js';
	import { BlockBody, parseWiki } from '#lib/editor/index.js';
	import Icon from '../Icon.svelte';
	import Button from '../ui/Button.svelte';
	import Field from '../ui/Field.svelte';
	import Sheet from '../ui/Sheet.svelte';

	type Canvas = { title: string; body: string; rev: number; updatedAt: string; by: string };

	let {
		room,
		canvas,
		edit,
		onsaved
	}: {
		room: string;
		canvas: Canvas | null;
		/** `chat.moderate` in this room. */
		edit: boolean;
		/** The canvas changed (saved or taken down): reload the room's tools. */
		onsaved: () => void;
	} = $props();

	let open = $state(false);
	let writing = $state(false);
	let title = $state('');
	let body = $state('');
	let busy = $state(false);
	let problem = $state('');

	const doc = $derived(canvas ? parseWiki(canvas.body) : null);

	function view() {
		writing = false;
		problem = '';
		open = true;
	}
	function write() {
		title = canvas?.title ?? '';
		body = canvas?.body ?? '';
		problem = '';
		writing = true;
		open = true;
	}

	async function call(op: 'canvas' | 'uncanvas') {
		busy = true;
		problem = '';
		try {
			const r = await fetch('/my/chat/hub', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ op, room, title, body, rev: canvas?.rev ?? 0 })
			});
			const j = (await r.json().catch(() => ({}))) as { message?: string };
			if (!r.ok) {
				problem = j.message ?? 'That did not work. Try again.';
				return;
			}
			open = false;
			writing = false;
			onsaved();
		} finally {
			busy = false;
		}
	}
</script>

{#if canvas}
	<button type="button" class="pill" onclick={view} data-tour="chat-canvas">
		<Icon name="book" size={14} />
		<span>Canvas: {canvas.title}</span>
	</button>
{:else if edit}
	<button type="button" class="tool" onclick={write}>Add a canvas</button>
{/if}

<Sheet
	bind:open
	title={writing ? (canvas ? 'Change the canvas' : 'Add a canvas') : (canvas?.title ?? 'Canvas')}
	subtitle={!writing && canvas ? `Last changed by ${canvas.by}` : undefined}
	width="default"
	closeLabel="Close"
>
	{#if writing}
		<div class="form">
			<Field label="Title" id="cv-title" bind:value={title} max={CANVAS_TITLE_MAX} />
			<Field
				label="Words"
				id="cv-body"
				type="textarea"
				bind:value={body}
				max={CANVAS_BODY_MAX}
				hint="Headings start with #, lists with -, links are [words](https://address)."
			/>
		</div>
	{:else if doc}
		<div class="read"><BlockBody {doc} interactive={false} glossary={false} places={false} /></div>
	{/if}
	{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
	{#snippet footer()}
		{#if writing}
			<Button variant="secondary" onclick={() => (canvas ? view() : (open = false))}>Cancel</Button>
			<Button disabled={busy} onclick={() => void call('canvas')}>Save</Button>
		{:else}
			{#if edit}
				<Button variant="secondary" disabled={busy} onclick={() => void call('uncanvas')}>
					Take it down
				</Button>
				<Button variant="secondary" onclick={write}>Change it</Button>
			{/if}
			<Button onclick={() => (open = false)}>Close</Button>
		{/if}
	{/snippet}
</Sheet>

<style>
	.pill {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: var(--input-h);
		max-width: 100%;
		padding: 0 var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-pill);
		background: none;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		cursor: pointer;
		transition: background var(--dur-1) var(--ease-out);
	}
	.pill span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.pill:hover {
		background: var(--sf2);
	}
	.tool {
		min-height: var(--input-h);
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: none;
		color: var(--acc);
		font: inherit;
		font-size: var(--t-sm);
		cursor: pointer;
	}
	.tool:hover {
		background: var(--sf2);
	}
	.pill:focus-visible,
	.tool:focus-visible {
		outline: var(--ring-w-3) solid var(--acc);
		outline-offset: 2px; /* raw-ok: the ring sits just outside the control */
	}
	.form {
		display: grid;
		gap: var(--s-3);
	}
	.read {
		min-width: 0;
		overflow-wrap: anywhere;
		font-size: var(--t-read);
		line-height: var(--lh-read);
	}
	.problem {
		margin: var(--s-2) 0 0;
		color: var(--ink);
		font-weight: var(--w-semi);
	}
</style>
