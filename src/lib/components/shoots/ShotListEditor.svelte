<script lang="ts">
	import { jobName } from '#lib/catalog.js';
	// The shot list as it is typed (docs/DESIGN.md "Shot lists"). A small ProseMirror editor shows
	// the list the way the shoot sheet will: type "Photo: " (or Video:, Both:, Detail:) at the start
	// of a line and it becomes the chip, "! " marks a must-have, a line ending in ":" then Enter
	// becomes a heading, and words in brackets are drawn quiet. The toolbar does the same with
	// words on its buttons (and the keys shown on hover and to screen readers), and pasted text is
	// read with the same rules. It saves PLAIN TEXT into the form field `name` (the shoot's
	// `brief`), so nothing else changes. "Edit as text" swaps to the plain box.
	//
	// Until ProseMirror has loaded (a dynamic import: it is only fetched here) and with scripts
	// off, the plain box is what shows, so the form always works.
	import { onMount, tick, untrack } from 'svelte';
	import type { EditorView } from 'prosemirror-view';
	import { Button, Field } from '#lib/components/ui/index.js';
	import type { ShotActive } from '#lib/shot-list-editor/commands.js';

	let {
		value = $bindable(''),
		name = 'brief',
		id = 'shot-list',
		label = 'Shot list',
		hint = 'Type Photo: or Video: to tag a line, ! to mark a must-have, and end a line with a colon for a heading.',
		rows = 8
	}: {
		/** The brief as plain text. */
		value?: string;
		/** The form field the plain text is written to. */
		name?: string;
		id?: string;
		label?: string;
		hint?: string;
		rows?: number;
	} = $props();

	type Mod = typeof import('#lib/shot-list-editor/view.js');
	let mod = $state.raw<Mod | null>(null);
	let wantText = $state(false);
	let view = $state.raw<EditorView | null>(null);
	let active = $state<ShotActive>({ heading: false, tag: null, must: false });
	let key = $state('Ctrl');
	// What the editor last wrote, so a change that did not come from it reloads the document.
	let written = untrack(() => value);

	const rich = $derived(!!mod && !wantText);

	onMount(() => {
		key = /Mac|iPhone|iPad/i.test(navigator.platform) ? 'Cmd' : 'Ctrl';
		void import('#lib/shot-list-editor/view.js').then((m) => (mod = m));
		return () => view?.destroy();
	});

	// Mounts the editor into its box; the box goes away (and the view with it) in text mode.
	function editor(node: HTMLElement) {
		const m = mod!;
		const v = m.createShotView(
			node,
			untrack(() => value),
			{
				onText: (text) => {
					written = text;
					value = text;
				},
				onState: (vw) => (active = m.activeIn(vw.state))
			},
			{
				role: 'textbox',
				'aria-multiline': 'true',
				'aria-labelledby': `${id}-label`,
				'aria-describedby': `${id}-hint`
			}
		);
		view = v;
		active = m.activeIn(v.state);
		return {
			destroy() {
				v.destroy();
				if (view === v) view = null;
			}
		};
	}

	// A value changed from outside (a template was picked, the text box was edited): reload it.
	$effect(() => {
		const v = value;
		if (view && mod && v !== written) {
			written = v;
			mod.setBrief(view, v);
		}
	});

	async function toggleText() {
		wantText = !wantText;
		if (!wantText) await tick();
	}

	function run(c: (s: EditorView['state'], d?: EditorView['dispatch']) => boolean) {
		if (!view) return;
		c(view.state, view.dispatch);
		view.focus();
	}
	const keep = (e: MouseEvent) => e.preventDefault();

	const TOOLS = $derived(
		mod
			? ([
					{
						id: 'heading',
						label: 'Heading',
						icon: 'list',
						keys: 'Alt+H',
						on: active.heading,
						cmd: mod.toggleHeading
					},
					{
						id: 'photo',
						label: jobName('photo'),
						icon: 'camera',
						keys: 'Alt+P',
						on: active.tag === 'photo',
						cmd: mod.setTag('photo')
					},
					{
						id: 'video',
						label: jobName('video'),
						icon: 'video',
						keys: 'Alt+V',
						on: active.tag === 'video',
						cmd: mod.setTag('video')
					},
					{
						id: 'both',
						label: 'Both',
						icon: 'layers',
						keys: 'Alt+B',
						on: active.tag === 'both',
						cmd: mod.setTag('both')
					},
					{
						id: 'detail',
						label: 'Detail',
						icon: 'search',
						keys: 'Alt+D',
						on: active.tag === 'detail',
						cmd: mod.setTag('detail')
					},
					{
						id: 'must',
						label: 'Must have',
						icon: 'star',
						keys: 'Alt+M',
						on: active.must,
						cmd: mod.toggleMust
					}
				] as const)
			: []
	);
</script>

<div class="sle">
	<div class="top">
		<span class="lbl" id="{id}-label">{label}</span>
		{#if mod}
			<Button variant="quiet" size="sm" type="button" onclick={toggleText}>
				{wantText ? 'Back to the editor' : 'Edit as text'}
			</Button>
		{/if}
	</div>

	{#if rich}
		<div class="bar" role="toolbar" aria-label="Format the shot list" aria-controls="{id}-doc">
			{#each TOOLS as t (t.id)}
				<Button
					variant={t.on ? 'secondary' : 'quiet'}
					size="sm"
					type="button"
					icon={t.icon}
					aria-pressed={t.on}
					aria-keyshortcuts="{key === 'Cmd' ? 'Meta' : 'Control'}+{t.keys}"
					title="{t.label} ({key}+{t.keys})"
					onmousedown={keep}
					onclick={() => run(t.cmd)}
				>
					{t.label}
				</Button>
			{/each}
		</div>
		<div class="host" id="{id}-doc" use:editor></div>
		<input type="hidden" {name} {value} />
		<p class="hint" id="{id}-hint">{hint}</p>
	{:else}
		<Field
			{label}
			hideLabel
			{id}
			{name}
			type="textarea"
			{rows}
			bind:value
			hint="One shot or note per line. Start a line with Photo:, Video:, Both: or Detail: to tag it, ! for a must-have, and end a line with a colon for a heading."
		/>
	{/if}
</div>

<style>
	.sle {
		display: grid;
		gap: var(--s-2);
		min-width: 0;
		--meta-w: 6.5em;
		container: sle / inline-size;
	}
	/* Phone-wide, the chip and star sit in a row above the words so the words keep the width
	   (the same rule as ShotList). */
	@container sle (max-width: 30rem) {
		.sle .host :global(.sle-shot) {
			grid-template-columns: minmax(0, 1fr);
			row-gap: var(--s-1);
		}
		.sle .host :global(.sle-meta) {
			flex-direction: row;
			flex-wrap: wrap;
			align-items: center;
		}
		.sle .host :global(.sle-meta:empty) {
			display: none;
		}
	}
	.top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
	}
	.lbl {
		font-weight: var(--w-semi);
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1);
	}
	.host {
		min-height: calc(var(--btn-h) * 3);
		padding: var(--s-2) var(--s-3);
		border: 1px solid var(--ctl);
		border-radius: var(--r-sm);
		background: var(--field);
	}
	.host:focus-within {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-1);
	}
	.hint {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.host :global(.sle-doc) {
		display: grid;
		gap: var(--s-1);
		outline: none;
		white-space: pre-wrap;
		word-wrap: break-word;
		min-height: calc(var(--btn-h) * 3 - var(--s-4));
		align-content: start;
	}
	.host :global(.sle-shot) {
		display: grid;
		grid-template-columns: var(--meta-w) minmax(0, 1fr);
		gap: var(--s-2);
		align-items: start;
		min-height: var(--btn-h-sm);
		padding: var(--s-1) 0;
	}
	.host :global(.sle-meta) {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-1);
		user-select: none;
	}
	.host :global(.sle-chip) {
		display: inline-flex;
		align-items: center;
		min-height: var(--chip-status);
		padding: 0 var(--s-2h);
		border-radius: var(--r-pill);
		background: var(--huebg);
		color: var(--hue);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.host :global(.sle-must) {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.host :global(.sle-text) {
		min-width: 0;
		line-height: var(--lh-body);
	}
	.host :global(.sle-note) {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.host :global(.sle-heading) {
		margin: 0;
		padding-top: var(--s-2);
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	@media (pointer: coarse) {
		.host :global(.sle-shot) {
			min-height: var(--tap);
		}
	}
</style>
