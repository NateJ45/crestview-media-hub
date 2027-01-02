<script lang="ts">
	// The form for one section (or one list item inside it), generated from the registry's
	// field kinds (src/lib/blocks/registry.ts). `obj` is the editor's live state: inputs write
	// straight into it. Lists (lines, links, items) can grow, shrink and move with buttons;
	// nothing is drag-only. `problems` holds the server's plain-words messages by field path.
	import FieldForm from './FieldForm.svelte';
	import { page } from '$app/state';
	import { withFrom } from '#lib/back-link.js';
	import { rise } from '#lib/motion.js';
	import PhotoPicker from './PhotoPicker.svelte';
	import VideoPicker from './VideoPicker.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { safeHref } from '#lib/blocks/inline.js';
	import type { Field } from '#lib/blocks/registry.js';
	import { ADDRESS_HELP, choiceWords, emptyItem, INLINE_BLOCKS, moved } from '#lib/blocks/edit.js';
	import { Skeleton, Streamed } from '#lib/components/ui/index.js';
	import type { PhotoChoice, VideoChoice } from './+page.server.js';

	type Obj = Record<string, unknown>;
	type Link = { label: string; href: string };

	let {
		obj,
		fields,
		prefix = '',
		idBase,
		problems,
		photos,
		videos,
		style
	}: {
		obj: Obj;
		fields: Field[];
		prefix?: string;
		idBase: string;
		problems: Map<string, string>;
		photos: PhotoChoice[];
		videos: VideoChoice[];
		/** The section's style, handed down to the list items (they have none of their own). */
		style?: string;
	} = $props();

	const look = $derived(style ?? String(obj.variant ?? ''));
	// Only what this style draws, under the name it has there.
	const drawn = $derived(
		fields
			.filter((f) => !f.elsewhere && (!f.styles || f.styles.includes(look)))
			.map((f) => (f.labels?.[look] ? { ...f, label: f.labels[look] } : f))
	);
	/** A list item by its own words, so the right one is found at a glance. */
	const nameOf = (item: Obj) =>
		[item.title, item.name, item.label, item.caption].find(
			(v) => typeof v === 'string' && v.trim()
		);

	const idOf = (path: string) => `${idBase}-${path.replace(/[^a-z0-9]+/gi, '-')}`;
	const err = (path: string) => problems.get(path) ?? null;
	const badHref = (href: string) => href.trim() !== '' && !safeHref(href.trim());
	const describe = (id: string, hint: boolean, error: boolean) =>
		[hint ? `${id}-hint` : '', error ? `${id}-err` : ''].filter(Boolean).join(' ') || undefined;

	function list<T>(name: string): T[] {
		const v = obj[name];
		return Array.isArray(v) ? (v as T[]) : [];
	}
	function move(name: string, i: number, by: -1 | 1) {
		obj[name] = moved(list(name), i, by);
	}
	function removeAt(name: string, i: number) {
		obj[name] = list(name).filter((_, j) => j !== i);
	}
	function add(name: string, value: unknown) {
		obj[name] = [...list(name), value];
	}
	function linkOn(name: string, on: boolean) {
		obj[name] = on ? { label: '', href: '' } : null;
	}

	// The editor for formatted words brings the hub's whole Markdown reader with it, and most sections
	// have none: it is sent for with the first section that does, and its box keeps its place meanwhile
	// (docs/PERFORMANCE.md "What a page sends, and a slow phone"). The page fetches it ahead of need.
	const editor = () => {
		const code = import('#lib/editor/BlockEditor.svelte');
		// If it does not come, the box says so, with "Try again" (Streamed below).
		code.catch(() => {});
		return code;
	};
	let again = $state.raw<ReturnType<typeof editor> | null>(null);
	const code = $derived(again ?? (fields.some((f) => f.kind === 'inline') ? editor() : null));
</script>

{#snippet rowTools(name: string, i: number, count: number, what: string)}
	<div class="tools">
		<button
			type="button"
			class="tool"
			disabled={i === 0}
			onclick={() => move(name, i, -1)}
			aria-label="Move {what} {i + 1} up"
		>
			<Icon name="arrow-up" size={18} /><span>Up</span>
		</button>
		<button
			type="button"
			class="tool"
			disabled={i === count - 1}
			onclick={() => move(name, i, 1)}
			aria-label="Move {what} {i + 1} down"
		>
			<Icon name="arrow-down" size={18} /><span>Down</span>
		</button>
		<button
			type="button"
			class="tool bad"
			onclick={() => removeAt(name, i)}
			aria-label="Remove {what} {i + 1}"
		>
			<Icon name="close" size={18} /><span>Remove</span>
		</button>
	</div>
{/snippet}

{#snippet linkPair(path: string, link: Link, legend: string)}
	{@const id = idOf(path)}
	{@const e =
		err(path) ?? (badHref(link.href) ? `That address will not work. ${ADDRESS_HELP}` : null)}
	<div class="pair">
		<label class="sub">
			<span>Words on it</span>
			<input class="input" bind:value={link.label} aria-label="{legend}: words on it" />
		</label>
		<label class="sub">
			<span>Address</span>
			<input
				class="input"
				{id}
				bind:value={link.href}
				inputmode="url"
				autocapitalize="off"
				spellcheck="false"
				placeholder="/jobs or https://..."
				aria-invalid={e ? 'true' : undefined}
				aria-describedby={e ? `${id}-err` : undefined}
				aria-label="{legend}: address"
			/>
		</label>
		{#if e}<p class="err" id="{id}-err">{e}</p>{/if}
	</div>
{/snippet}

<div class="fields">
	{#each drawn as f (f.name)}
		{@const path = `${prefix}${f.name}`}
		{@const id = idOf(path)}
		{@const e = err(path)}
		{#if f.kind === 'inline'}
			<!-- Formatted words: the page draws bold, slanted and links (InlineText), so these get
			     the shared editor with only those buttons. Short fields stay plain boxes. -->
			<div class="field">
				<p class="label" id="{id}-label">{f.label}</p>
				{#if f.help}<p class="hint" id="{id}-hint">{f.help}</p>{/if}
				<div class="rich" role="group" aria-labelledby="{id}-label">
					<Streamed
						value={code}
						words="The box for these words did not open. Check your connection."
						retry={() => (again = editor())}
					>
						{#snippet outline()}
							<Skeleton variant="block" height={175} label="Opening the words" />
						{/snippet}
						{#snippet children(m)}
							<m.default
								small
								label={f.label}
								bind:value={() => (obj[f.name] as string) ?? '', (v) => (obj[f.name] = v)}
								blocks={INLINE_BLOCKS}
								error={e}
							/>
						{/snippet}
					</Streamed>
				</div>
			</div>
		{:else if f.kind === 'text' || f.kind === 'number'}
			{@const hint = f.help}
			{@const addr = f.address && typeof obj[f.name] === 'string' && badHref(obj[f.name] as string)}
			{@const shown = e ?? (addr ? `That address will not work. ${ADDRESS_HELP}` : null)}
			<div class="field">
				<label for={id}>{f.label}</label>
				{#if hint}<p class="hint" id="{id}-hint">{hint}</p>{/if}
				<input
					class="input"
					{id}
					type={f.kind === 'number' ? 'number' : undefined}
					min={f.kind === 'number' ? f.min : undefined}
					max={f.kind === 'number' ? f.max : undefined}
					maxlength={f.kind === 'text' ? f.max : undefined}
					value={(obj[f.name] as string | number | null | undefined) ?? ''}
					oninput={(ev) => {
						const raw = ev.currentTarget.value;
						if (f.kind === 'number') {
							// A whole number, or empty (the field is left out).
							if (raw.trim() === '') delete obj[f.name];
							else obj[f.name] = Number(raw);
						} else obj[f.name] = raw;
					}}
					aria-invalid={shown ? 'true' : undefined}
					aria-describedby={describe(id, !!hint, !!shown)}
					inputmode={f.address ? 'url' : undefined}
				/>
				{#if f.max !== undefined && f.kind === 'text'}
					{@const used = String(obj[f.name] ?? '').length}
					<p class="hint">{used} of {f.max} characters</p>
				{/if}
				{#if shown}<p class="err" id="{id}-err" in:rise={{ duration: 160, y: 4 }}>{shown}</p>{/if}
			</div>
		{:else if f.kind === 'longtext'}
			<div class="field">
				<label for={id}>{f.label}</label>
				{#if f.help}<p class="hint" id="{id}-hint">{f.help}</p>{/if}
				<textarea
					class="input"
					{id}
					rows="4"
					maxlength={f.max}
					value={obj[f.name] as string}
					oninput={(ev) => (obj[f.name] = ev.currentTarget.value)}
					aria-invalid={e ? 'true' : undefined}
					aria-describedby={describe(id, !!f.help, !!e)}></textarea>
				{#if f.max !== undefined}
					{@const used = String(obj[f.name] ?? '').length}
					<p class="hint">{used} of {f.max} characters</p>
				{/if}
				{#if e}<p class="err" id="{id}-err">{e}</p>{/if}
			</div>
		{:else if f.kind === 'select'}
			<div class="field">
				<label for={id}>{f.label}</label>
				<select
					class="input"
					{id}
					value={(obj[f.name] as string | undefined) ?? ''}
					onchange={(ev) => {
						const v = ev.currentTarget.value;
						if (v) obj[f.name] = v;
						else delete obj[f.name];
					}}
					aria-invalid={e ? 'true' : undefined}
					aria-describedby={e ? `${id}-err` : undefined}
				>
					{#if f.optional}<option value="">Not set</option>{/if}
					{#each f.options ?? [] as o (o)}
						<option value={o}>{choiceWords(o, f.name)}</option>
					{/each}
				</select>
				{#if e}<p class="err" id="{id}-err">{e}</p>{/if}
			</div>
		{:else if f.kind === 'video' || f.kind === 'media'}
			<VideoPicker
				label={f.label}
				{id}
				{videos}
				photos={f.kind === 'media' ? photos : null}
				error={e}
				help={f.help ?? null}
				none={f.kind === 'media' ? 'Nothing chosen: pick a picture or a clip.' : undefined}
				value={(obj[f.name] as string | null | undefined) || null}
				onpick={(ref) => {
					if (ref) obj[f.name] = ref;
					else if (f.kind === 'video') obj[f.name] = null;
					else if (f.leaveOut) delete obj[f.name];
					else obj[f.name] = '';
				}}
			/>
		{:else if f.kind === 'photo'}
			<PhotoPicker
				label={f.label}
				{id}
				{photos}
				error={e}
				value={(obj[f.name] as string | null) ?? null}
				onpick={(ref) => (obj[f.name] = ref)}
			/>
		{:else if f.kind === 'link'}
			{@const link = obj[f.name] as Link | null}
			<fieldset class="group">
				<legend>{f.label}</legend>
				{#if link}
					{@render linkPair(path, link, f.label)}
					{#if f.optional}
						<button type="button" class="tool bad" onclick={() => linkOn(f.name, false)}>
							<Icon name="close" size={18} /><span>No link here</span>
						</button>
					{/if}
				{:else}
					<p class="hint">No link.</p>
					<button type="button" class="tool" onclick={() => linkOn(f.name, true)}>
						<Icon name="plus" size={18} /><span>Add a link</span>
					</button>
				{/if}
				{#if e && !link}<p class="err">{e}</p>{/if}
			</fieldset>
		{:else if f.kind === 'links'}
			{@const links = list<Link>(f.name)}
			<fieldset class="group">
				<legend>{f.label}</legend>
				{#if e}<p class="err">{e}</p>{/if}
				<ol class="items">
					{#each links as l, i (i)}
						<li class="item">
							<p class="item-h">Link {i + 1}</p>
							{@render linkPair(`${path}[${i}]`, l, `Link ${i + 1}`)}
							{@render rowTools(f.name, i, links.length, 'link')}
						</li>
					{/each}
				</ol>
				<button type="button" class="tool" onclick={() => add(f.name, { label: '', href: '' })}>
					<Icon name="plus" size={18} /><span>Add a link</span>
				</button>
			</fieldset>
		{:else if f.kind === 'lines'}
			{@const lines = list<string>(f.name)}
			<fieldset class="group">
				<legend>{f.label}</legend>
				{#if e}<p class="err">{e}</p>{/if}
				<ol class="items">
					{#each lines as line, i (i)}
						<li class="item line">
							{#if f.options}
								<select
									class="input"
									value={line}
									aria-label="{f.label}, line {i + 1}"
									onchange={(ev) => {
										const next = [...lines];
										next[i] = ev.currentTarget.value;
										obj[f.name] = next;
									}}
								>
									{#each f.options as o (o)}<option value={o}>
											{choiceWords(o, f.name)}
										</option>{/each}
								</select>
							{:else}
								<input
									class="input"
									value={line}
									aria-label="{f.label}, line {i + 1}"
									oninput={(ev) => {
										const next = [...lines];
										next[i] = ev.currentTarget.value;
										obj[f.name] = next;
									}}
								/>
							{/if}
							{@render rowTools(f.name, i, lines.length, 'line')}
						</li>
					{/each}
				</ol>
				<button
					type="button"
					class="tool"
					onclick={() => add(f.name, f.options ? f.options[0] : '')}
				>
					<Icon name="plus" size={18} /><span>Add a line</span>
				</button>
			</fieldset>
		{:else if f.kind === 'items'}
			{@const items = list<Obj>(f.name)}
			<fieldset class="group">
				<legend>{f.label}</legend>
				{#if f.help}<p class="hint">{f.help}</p>{/if}
				{#if e}<p class="err">{e}</p>{/if}
				<ol class="items">
					{#each items as item, i (i)}
						<li class="item card">
							<p class="item-h">{i + 1}. {nameOf(item) ?? f.label}</p>
							{#if f.home && item[f.home.by]}
								<a
									class="tool"
									href={withFrom(
										f.home.href + item[f.home.by],
										page.url.pathname + page.url.search
									)}
								>
									<Icon name="edit" size={18} /><span>Change what {item.name || 'it'} says</span>
								</a>
							{/if}
							<FieldForm
								obj={item}
								fields={f.of ?? []}
								prefix="{path}[{i}]."
								idBase="{idBase}-{f.name}-{i}"
								{problems}
								{photos}
								{videos}
								style={look}
							/>
							{@render rowTools(f.name, i, items.length, 'item')}
						</li>
					{/each}
				</ol>
				<button
					type="button"
					class="tool"
					disabled={f.max !== undefined && items.length >= f.max}
					onclick={() => add(f.name, emptyItem(f.of ?? []))}
				>
					<Icon name="plus" size={18} /><span>Add another</span>
				</button>
			</fieldset>
		{/if}
	{/each}
</div>

<style>
	.fields {
		display: flex;
		flex-direction: column;
		gap: var(--s-5);
	}
	.field,
	.sub {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		min-width: 0;
	}
	.field > label,
	.field > .label,
	legend {
		font-weight: var(--w-bold);
	}
	.field > .label {
		margin: 0;
	}
	.rich {
		min-width: 0;
	}
	.sub > span {
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.hint {
		margin: 0;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.err {
		margin: 0;
		color: var(--badink);
		font-weight: var(--w-semi);
	}
	.input {
		font-size: var(--t-base);
	}
	select.input {
		padding-right: var(--s-3);
	}
	.group {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		padding: 0;
		margin-bottom: var(--s-2);
	}
	.pair {
		display: grid;
		gap: var(--s-3);
	}
	@media (min-width: 640px) {
		.pair {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		}
		.pair .err {
			grid-column: 1 / -1;
		}
	}
	.items {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.item {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		padding-left: var(--s-3);
		border-left: 3px solid var(--ln2);
	}
	.item.card {
		padding: var(--s-4);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.item-h {
		margin: 0;
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	.tools {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.tool {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		padding: 0 var(--s-3);
		border: 1px solid var(--ln2);
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		font-weight: var(--w-semi);
		cursor: pointer;
		align-self: flex-start;
		transition:
			background var(--dur-1) var(--press),
			transform var(--dur-1) var(--press);
	}
	.tool:hover:not(:disabled) {
		background: var(--accbg);
	}
	.tool:active:not(:disabled) {
		transform: scale(0.97);
	}
	.tool:disabled {
		opacity: 0.45;
		cursor: default;
	}
	.tool.bad {
		color: var(--badink);
	}
	.tool:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	@media (prefers-reduced-motion: reduce) {
		.tool {
			transition: none;
		}
	}
</style>
