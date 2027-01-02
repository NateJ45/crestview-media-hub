<script lang="ts" module>
	import type { ToolName } from './ToolIcon.svelte';

	/** One choice in the "/" menu. */
	export interface SlashItem {
		id: string;
		label: string;
		icon: ToolName;
		/** Extra words people might type to find it. */
		words?: string;
		run: () => void;
	}

	/** What is on under the cursor, for the toolbar. */
	export interface RichActive {
		bold: boolean;
		italic: boolean;
		heading: number | null;
		list: 'bullet' | 'ordered' | null;
		box: string | null;
		link: string | null;
		table: boolean;
	}
</script>

<script lang="ts">
	// The formatted body editor: the guide as it will look, typed into directly. The stored
	// format stays Markdown (value): each change is written back with saveMarkdown, which keeps
	// every untouched block exactly as it was. ProseMirror itself (rich/kit.ts) loads only here, after the page is up.
	import { onMount, tick } from 'svelte';
	import type { Command } from 'prosemirror-state';
	import type { EditorView } from 'prosemirror-view';
	// Types only: ProseMirror itself comes in with the kit, on demand (rich/kit.ts).
	import type { Kit, Loaded, SlashState } from '#lib/editor/rich/kit.js';
	import ToolIcon from './ToolIcon.svelte';

	let {
		value = $bindable(''),
		items,
		active = $bindable(),
		describedby,
		invalid = false,
		label = 'The guide',
		placeholder = 'Start writing here.',
		onunsafe,
		onlinkkey
	}: {
		value?: string;
		items: SlashItem[];
		active?: RichActive;
		describedby?: string;
		invalid?: boolean;
		/** What screen readers call the writing area. */
		label?: string;
		/** What an empty one says where the first words go. */
		placeholder?: string;
		/** The page (or a change) cannot be shown formatted without changing it: use Markdown. */
		onunsafe: (why: string) => void;
		onlinkkey: () => void;
	} = $props();

	let host = $state<HTMLDivElement>();
	let view: EditorView | null = null;
	let mod: Kit | null = null;
	let loaded: Loaded | null = null;
	/** The Markdown the editor last loaded or wrote, to tell our own changes from outside ones. */
	let last: string | null = null;
	let ready = $state(false);
	/** Nothing written yet: one empty line. */
	let blank = $state(false);
	const isBlank = (v: EditorView) => {
		const { childCount, firstChild } = v.state.doc;
		return childCount === 1 && firstChild?.type.name === 'paragraph' && !firstChild.content.size;
	};

	const NONE: RichActive = {
		bold: false,
		italic: false,
		heading: null,
		list: null,
		box: null,
		link: null,
		table: false
	};

	/** What is on under the cursor; nothing while the writing area does not have the keyboard. */
	function readActive(v: EditorView): RichActive {
		const k = mod;
		if (!k || !v.hasFocus()) return NONE;
		const s = v.state;
		return {
			bold: k.markActive(s, k.schema.marks.strong),
			italic: k.markActive(s, k.schema.marks.em),
			heading: k.headingLevel(s),
			list: k.listKind(s),
			box: k.boxKind(s),
			link: k.linkAt(s)?.href ?? null,
			table: k.inTable(s)
		};
	}

	let checkTimer: ReturnType<typeof setTimeout> | undefined;

	function build(md: string) {
		if (!mod || !host) return;
		const l = mod.loadMarkdown(md);
		view?.destroy();
		view = null;
		last = md;
		if (!l.safe) {
			loaded = null;
			ready = false;
			onunsafe(
				'This guide has something the formatted view cannot show exactly, so it opens as Markdown. Nothing has changed.'
			);
			return;
		}
		loaded = l;
		view = mod.createView(
			host,
			l.doc,
			{
				onChange(v, changed) {
					active = readActive(v);
					blank = isBlank(v);
					if (!changed || !loaded) return;
					const md = mod!.saveMarkdown(loaded, v.state.doc);
					last = md;
					value = md;
					// A moment later, prove the Markdown reads like what is on screen.
					clearTimeout(checkTimer);
					checkTimer = setTimeout(() => {
						if (view && !mod!.savesFaithfully(view.state.doc, md) && last === md) {
							onunsafe(
								'That change could not be kept formatted exactly, so the editor has switched to Markdown. Nothing was lost.'
							);
						}
					}, 400);
				},
				onSlash: (s) => {
					slash = s;
					pick = 0;
				},
				slashKey,
				onLinkKey: () => onlinkkey()
			},
			{
				role: 'textbox',
				'aria-multiline': 'true',
				'aria-label': label,
				...(describedby ? { 'aria-describedby': describedby } : {}),
				...(invalid ? { 'aria-invalid': 'true' } : {})
			}
		);
		active = readActive(view);
		blank = isBlank(view);
		ready = true;
	}

	onMount(() => {
		let gone = false;
		void import('#lib/editor/rich/kit.js').then((m) => {
			if (gone) return;
			mod = m;
			build(value);
		});
		return () => {
			gone = true;
			clearTimeout(checkTimer);
			view?.destroy();
			view = null;
		};
	});

	// Outside changes (a kept draft, Discard changes) load the new text.
	$effect(() => {
		const v = value;
		if (mod && last !== null && v !== last) build(v);
	});

	/**
	 * Run a command on the editor and give it the keyboard back. A command is named through the
	 * kit (`(k) => k.toggleBold`), so the toolbar never imports ProseMirror itself.
	 */
	export function run(pick: (k: Kit) => Command) {
		if (!view || !mod) return false;
		const cmd = pick(mod);
		const done = cmd(view.state, view.dispatch, view);
		view.focus();
		return done;
	}
	export function focus() {
		view?.focus();
	}
	export const isReady = () => ready;

	// ---- The "/" menu ----

	let slash = $state<SlashState | null>(null);
	let pick = $state(0);
	const shown = $derived.by(() => {
		const q = (slash?.query ?? '').trim().toLowerCase();
		if (!q) return items;
		return items.filter((i) => `${i.label} ${i.words ?? ''}`.toLowerCase().includes(q));
	});

	function choose(item: SlashItem | undefined) {
		if (!item || !view || !slash || !mod) return;
		mod.clearSlash(view, slash);
		slash = null;
		item.run();
	}

	function slashKey(key: string): boolean {
		if (!slash) return false;
		if (key === 'Escape') {
			slash = null;
			return true;
		}
		if (!shown.length) return false;
		if (key === 'ArrowDown') pick = (pick + 1) % shown.length;
		else if (key === 'ArrowUp') pick = (pick - 1 + shown.length) % shown.length;
		else if (key === 'Enter' || key === 'Tab') choose(shown[pick]);
		else return false;
		void tick().then(() =>
			document.getElementById(`rx-slash-${pick}`)?.scrollIntoView({ block: 'nearest' })
		);
		return true;
	}

	/** Below the "/" when there is room, else above it; never off the side of a phone. */
	const menuStyle = $derived.by(() => {
		if (!slash || typeof window === 'undefined') return '';
		const w = Math.min(340, window.innerWidth - 32);
		const left = Math.max(16, Math.min(slash.left, window.innerWidth - w - 16));
		const below = window.innerHeight - slash.bottom > 320;
		return below
			? `left:${left}px;top:${slash.bottom + 6}px;width:${w}px`
			: `left:${left}px;bottom:${window.innerHeight - slash.top + 6}px;width:${w}px`;
	});
</script>

<div
	class="rich"
	class:invalid
	class:blank
	style:--say={JSON.stringify(placeholder)}
	bind:this={host}
	onfocusin={() => view && (active = readActive(view))}
	onfocusout={() => setTimeout(() => view && (active = readActive(view)), 0)}
></div>
{#if !ready}
	<p class="loading" aria-live="polite">Opening the editor...</p>
{/if}

{#if slash}
	<div class="slash" style={menuStyle} role="listbox" aria-label="Add a block" tabindex="-1">
		<p class="slash-h" aria-hidden="true">
			{slash.query ? `Blocks matching "${slash.query}"` : 'Add a block'}
		</p>
		{#each shown as item, i (item.id)}
			<button
				type="button"
				role="option"
				id="rx-slash-{i}"
				aria-selected={i === pick}
				class:on={i === pick}
				onmousedown={(e) => e.preventDefault()}
				onmouseenter={() => (pick = i)}
				onclick={() => choose(item)}
			>
				<ToolIcon name={item.icon} /><span>{item.label}</span>
			</button>
		{:else}
			<p class="slash-none">No block called that. Press Esc to keep typing.</p>
		{/each}
	</div>
{/if}

<style>
	.loading {
		color: var(--ink2);
		padding: var(--s-4) 0;
	}

	/* ---- The document: as close to the reader as editing allows ---- */
	.rich :global(.rx-doc) {
		min-height: 50vh;
		padding: var(--s-2) 0 var(--s-8);
		outline: none;
		font-size: var(--t-md);
		line-height: var(--lh-read);
		color: var(--ink);
		overflow-wrap: anywhere;
		white-space: pre-wrap;
		word-wrap: break-word;
		scroll-margin-top: calc(var(--fx-top, 0px) + var(--tools-h, 61px) + 16px);
		caret-color: var(--acc);
	}
	/* An empty page says where to write, until the first letter. The label and the hint say it to a
	   screen reader, so the words drawn here are for the eye. */
	.rich.blank :global(.rx-doc > p:first-child) {
		position: relative;
	}
	.rich.blank :global(.rx-doc > p:first-child::before) {
		content: var(--say);
		position: absolute;
		inset: 0 auto auto 0;
		color: var(--ink3);
		pointer-events: none;
	}
	@supports (content: 'a' / 'b') {
		.rich.blank :global(.rx-doc > p:first-child::before) {
			content: var(--say) / '';
		}
	}
	.rich.invalid :global(.rx-doc) {
		box-shadow: inset 3px 0 0 var(--bad);
		padding-left: var(--s-3);
	}
	.rich :global(.rx-doc:focus-visible) {
		outline: none;
	}
	.rich :global(.rx-doc > * + *) {
		margin-top: var(--s-4);
	}
	.rich :global(.rx-doc :is(h2, h3, h4)) {
		line-height: var(--lh-head);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-head);
		margin-top: var(--s-8);
	}
	.rich :global(.rx-doc h2) {
		font-size: var(--t-xl);
	}
	.rich :global(.rx-doc h3) {
		font-size: var(--t-lg);
	}
	.rich :global(.rx-doc h4) {
		font-size: var(--t-md);
	}
	.rich :global(.rx-doc a) {
		color: var(--acc);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.rich :global(.rx-doc code) {
		font-family: var(--mono, ui-monospace, monospace);
		font-size: 0.9em;
		padding: 1px var(--s-1h);
		border-radius: var(--r-xs);
		background: var(--sf2, var(--sf));
	}
	.rich :global(.rx-doc pre) {
		padding: var(--s-4);
		border-radius: var(--r-sm);
		background: var(--sf2, var(--sf));
		white-space: pre-wrap;
	}
	.rich :global(.rx-doc pre code) {
		padding: 0;
		background: none;
	}
	.rich :global(.rx-doc :is(ul, ol)) {
		padding-left: 1.6em;
	}
	.rich :global(.rx-doc li + li) {
		margin-top: var(--s-1);
	}
	.rich :global(.rx-doc li > * + *) {
		margin-top: var(--s-2);
	}
	.rich :global(.rx-doc blockquote) {
		padding-left: var(--s-4);
		border-left: 4px solid var(--ln2);
		color: var(--ink2);
	}
	.rich :global(.rx-doc hr) {
		border: 0;
		border-top: 2px solid var(--ln2);
		margin-block: var(--s-6);
	}
	.rich :global(.ProseMirror-selectednode) {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}

	/* Steps: a numbered list at the top of the page (or in a box or section) is Steps in the
	   reader, with big numbers in circles. Nested numbered lists stay plain. */
	.rich :global(:is(.rx-doc, .rx-body) > ol) {
		list-style: none;
		padding-left: 0;
		counter-reset: rx-step;
	}
	.rich :global(:is(.rx-doc, .rx-body) > ol > li) {
		position: relative;
		counter-increment: rx-step;
		padding: var(--s-2) 0 var(--s-2) calc(var(--s-12) + var(--s-2));
		min-height: 44px;
		border-bottom: 1px solid var(--ln);
	}
	.rich :global(:is(.rx-doc, .rx-body) > ol > li::before) {
		content: counter(rx-step);
		position: absolute;
		left: 0;
		top: var(--s-1h);
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		border-radius: 50%;
		background: var(--accbg);
		color: var(--acc);
		font-weight: var(--w-bold);
	}

	/* Tables: header row bold, cells with room to tap. */
	.rich :global(.rx-doc table) {
		display: block;
		max-width: 100%;
		overflow-x: auto;
		border-collapse: collapse;
		font-size: var(--t-base);
		overflow-wrap: normal;
	}
	.rich :global(.rx-doc :is(td, th)) {
		position: relative;
		min-width: 7rem;
		padding: var(--s-2) var(--s-3);
		border: 1px solid var(--ln2);
		vertical-align: top;
		text-align: left;
	}
	.rich :global(.rx-doc th) {
		background: var(--sf);
		font-weight: var(--w-bold);
	}
	.rich :global(.rx-doc .selectedCell) {
		background: var(--accbg);
	}
	.rich :global(.rx-doc .column-resize-handle) {
		position: absolute;
		right: calc(var(--s-h) * -1);
		top: 0;
		bottom: 0;
		width: 4px;
		background: var(--sky);
		pointer-events: none;
	}

	/* Boxes: the same tints and label words as the reader. */
	.rich :global(.rx-callout) {
		--edge: var(--sky);
		--tint: var(--skybg);
		--lab: var(--acc);
		padding: var(--s-3) var(--s-4) var(--s-4) var(--s-5);
		border-radius: var(--r-sm);
		background: var(--tint);
		box-shadow: inset 4px 0 0 var(--edge);
	}
	.rich :global(.rx-callout.tip) {
		--edge: var(--ok);
		--tint: var(--okbg);
		--lab: var(--ok);
	}
	.rich :global(.rx-callout.warning) {
		--edge: var(--warn);
		--tint: var(--warnbg);
		--lab: var(--warn);
	}
	.rich :global(.rx-callout.fix) {
		--edge: var(--bad);
		--tint: var(--badbg);
		--lab: var(--badink);
	}
	.rich :global(.rx-details) {
		padding: var(--s-3) var(--s-4) var(--s-4);
		border: 1px solid var(--ln2);
		border-radius: var(--r-sm);
	}
	.rich :global(.rx-head) {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		margin-bottom: var(--s-2);
		white-space: normal;
	}
	.rich :global(.rx-body > * + *) {
		margin-top: var(--s-3);
	}
	.rich :global(.rx-kind),
	.rich :global(.rx-title),
	.rich :global(.rx-figure input) {
		min-height: 44px;
		padding: 0 var(--s-3);
		border: 1px solid var(--ln2);
		border-radius: var(--r-sm, 8px);
		background: var(--bg);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-base);
	}
	.rich :global(.rx-kind) {
		font-weight: var(--w-bold);
		color: var(--lab, var(--ink));
	}
	.rich :global(.rx-title) {
		flex: 1 1 12rem;
		min-width: 0;
	}
	.rich :global(.rx-tag) {
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	.rich :global(.rx-remove) {
		min-height: 44px;
		padding: 0 var(--s-3);
		border: 1px solid transparent;
		border-radius: var(--r-sm, 8px);
		background: transparent;
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		cursor: pointer;
		transition: background-color var(--dur-swap) ease;
	}
	.rich :global(.rx-remove:hover) {
		background: var(--sf);
		color: var(--ink);
	}
	.rich :global(:is(.rx-kind, .rx-title, .rx-remove, .rx-figure input):focus-visible) {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}

	/* Pictures and videos: the real thing, with the description under it. */
	.rich :global(.rx-figure) {
		margin-inline: 0;
		margin-bottom: 0;
	}
	.rich :global(.rx-figure img),
	.rich :global(.rx-video img) {
		display: block;
		max-width: 100%;
		max-height: 420px;
		border-radius: var(--r-sm);
		background: var(--sf);
	}
	.rich :global(.rx-figure figcaption) {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		margin-top: var(--s-2);
		white-space: normal;
	}
	.rich :global(.rx-figure label) {
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
		flex-basis: 100%;
	}
	.rich :global(.rx-figure input) {
		flex: 1 1 14rem;
		min-width: 0;
	}
	.rich :global(.rx-video) {
		max-width: 480px;
	}
	.rich :global(.rx-video .rx-head) {
		margin-top: var(--s-2);
	}
	.rich :global(.ProseMirror-gapcursor) {
		display: none;
		pointer-events: none;
		position: relative;
	}
	.rich :global(.ProseMirror-focused .ProseMirror-gapcursor) {
		display: block;
	}
	.rich :global(.ProseMirror-gapcursor::after) {
		content: '';
		display: block;
		position: absolute;
		top: calc(var(--s-h) * -1);
		width: 24px;
		border-top: 2px solid var(--ink);
		animation: rx-blink 1.1s steps(2, start) infinite;
	}
	@keyframes rx-blink {
		to {
			visibility: hidden;
		}
	}

	/* ---- The "/" menu ---- */
	.slash {
		position: fixed;
		z-index: var(--z-popover);
		max-height: min(360px, 60dvh);
		overflow-y: auto;
		padding: var(--s-2);
		border: 1px solid var(--ln2);
		border-radius: var(--r-lg);
		background: var(--bg);
		box-shadow: var(--elev-lifted);
		animation: rx-pop var(--dur-1) ease-out;
	}
	@keyframes rx-pop {
		from {
			opacity: 0;
			transform: translateY(-4px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.slash {
			animation: none;
		}
	}
	.slash-h,
	.slash-none {
		padding: var(--s-1) var(--s-3) var(--s-2);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.slash button {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		min-height: 48px;
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-base);
		font-weight: var(--w-bold);
		text-align: left;
		cursor: pointer;
	}
	.slash button.on {
		background: var(--accbg);
		color: var(--acc);
	}
</style>
