<script lang="ts">
	// The body editor: a worded toolbar over a plain textarea, with a live preview. The
	// Markdown stays visible on purpose; the buttons wrap the selection or drop a starter at
	// the cursor. Edits go in with execCommand('insertText') where the browser has it, so the
	// browser's own undo keeps working, and with a plain assignment where it does not.
	import { tick, untrack } from 'svelte';
	import { Button, Field, Sheet } from '#lib/components/ui/index.js';
	import { downsizeImage } from '#lib/wiki/downsize.js';
	import {
		TABLE_SNIPPET,
		calloutBlock,
		detailsBlock,
		diffRange,
		imageMarkdown,
		insertBlock,
		lineButton,
		linkAt,
		toggleWrap,
		youtubeLink,
		type TextState
	} from '#lib/wiki/editor-text.js';
	import { parseWiki } from '#lib/wiki/markdown.js';
	import type { GuideChoice } from '#lib/wiki/tree-edit.js';
	import WikiBody from '../WikiBody.svelte';
	import ToolIcon, { type ToolName } from './ToolIcon.svelte';

	let {
		value = $bindable(''),
		guides,
		error = null
	}: { value?: string; guides: GuideChoice[]; error?: string | null } = $props();

	let ta = $state<HTMLTextAreaElement>();
	let tab = $state<'write' | 'preview'>('write');
	let doc = $state(parseWiki(untrack(() => value)));

	// The preview follows what is typed, a moment after the last key.
	$effect(() => {
		const v = value;
		const t = setTimeout(() => (doc = parseWiki(v)), 150);
		return () => clearTimeout(t);
	});

	// ---- Applying an edit ----

	let saved = { start: 0, end: 0 };

	function apply(next: (s: TextState) => TextState, useSaved = false) {
		const el = ta;
		if (!el) return;
		el.focus();
		if (useSaved) el.setSelectionRange(saved.start, saved.end);
		const before: TextState = { value: el.value, start: el.selectionStart, end: el.selectionEnd };
		const after = next(before);
		const d = diffRange(before.value, after.value);
		if (d.from !== d.to || d.insert) {
			el.setSelectionRange(d.from, d.to);
			let done = false;
			try {
				done = d.insert
					? document.execCommand('insertText', false, d.insert)
					: document.execCommand('delete');
			} catch {
				done = false;
			}
			if (!done || el.value !== after.value) {
				// No execCommand here (or it did something else): set the text directly.
				value = after.value;
				el.value = after.value;
			}
		}
		el.setSelectionRange(after.start, after.end);
	}

	// A sheet is a modal dialog: the textarea cannot take focus (so no native undo, and the
	// caret is lost) until it has closed. Let it close first, then put the text in.
	async function applyAfterSheet(next: (s: TextState) => TextState) {
		await tick();
		apply(next, true);
	}

	function history(cmd: 'undo' | 'redo') {
		ta?.focus();
		try {
			document.execCommand(cmd);
		} catch {
			/* nothing to undo here */
		}
	}

	function onKey(e: KeyboardEvent) {
		if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
		const k = e.key.toLowerCase();
		if (k === 'b') {
			e.preventDefault();
			apply((s) => toggleWrap(s, '**', 'bold words'));
		} else if (k === 'i') {
			e.preventDefault();
			apply((s) => toggleWrap(s, '_', 'italic words'));
		}
	}

	// ---- Sheets (link, guide link, picture, video) ----

	let linkOpen = $state(false);
	let guideOpen = $state(false);
	let pictureOpen = $state(false);
	let videoOpen = $state(false);

	function remember() {
		saved = { start: ta?.selectionStart ?? 0, end: ta?.selectionEnd ?? 0 };
	}
	async function openSheet(which: 'link' | 'guide' | 'picture' | 'video') {
		remember();
		await tick();
		if (which === 'link') {
			linkErr = '';
			linkOpen = true;
		}
		if (which === 'guide') {
			filter = '';
			guideOpen = true;
		}
		if (which === 'picture') {
			picErr = '';
			altErr = '';
			pictureOpen = true;
		}
		if (which === 'video') {
			videoErr = '';
			videoOpen = true;
		}
	}

	// Link
	let linkUrl = $state('');
	let linkErr = $state('');
	function addLink() {
		let u = linkUrl.trim();
		if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(u)) u = `https://${u}`;
		if (!/^(https?:\/\/\S+|mailto:\S+|tel:\S+|\/\S*|#\S*)$/.test(u)) {
			linkErr = 'Start the address with https://, for example https://example.org';
			return;
		}
		linkOpen = false;
		linkUrl = '';
		applyAfterSheet((s) => linkAt(s, u));
	}

	// Link to a guide
	let filter = $state('');
	const shown = $derived(
		guides.filter(
			(g) => !filter.trim() || g.title.toLowerCase().includes(filter.trim().toLowerCase())
		)
	);
	function addGuideLink(g: GuideChoice) {
		guideOpen = false;
		applyAfterSheet((s) => linkAt(s, `/wiki/${g.slug}`, g.title));
	}

	// Picture
	let picFile = $state<File | null>(null);
	let picAlt = $state('');
	let picBusy = $state(false);
	let picMsg = $state('');
	let picErr = $state('');
	let altErr = $state('');
	async function addPicture() {
		picErr = '';
		altErr = '';
		if (!picFile) {
			picErr = 'Choose a picture first.';
			return;
		}
		const alt = picAlt.trim();
		if (!alt) {
			altErr = 'Describe the picture in a few words, for people who cannot see it.';
			return;
		}
		picBusy = true;
		try {
			picMsg = 'Shrinking the picture...';
			const { file, note } = await downsizeImage(picFile);
			picMsg = `${note} Uploading...`;
			const body = new FormData();
			body.set('file', file);
			let json: { ok?: boolean; url?: string; message?: string } | null = null;
			try {
				const res = await fetch('/admin/wiki/upload', { method: 'POST', body });
				json = await res.json();
			} catch {
				throw new Error('The picture did not upload. Check the connection and try again.');
			}
			if (!json?.ok || !json.url)
				throw new Error(json?.message ?? 'The picture did not upload. Try again.');
			const md = imageMarkdown(alt, json.url);
			pictureOpen = false;
			picFile = null;
			picAlt = '';
			picMsg = '';
			applyAfterSheet((s) => insertBlock(s, md));
		} catch (e) {
			picErr = e instanceof Error ? e.message : 'The picture did not upload. Try again.';
			picMsg = '';
		} finally {
			picBusy = false;
		}
	}

	// Video
	let videoUrl = $state('');
	let videoErr = $state('');
	function addVideo() {
		const u = youtubeLink(videoUrl);
		if (!u) {
			videoErr = 'Paste a YouTube link, like https://www.youtube.com/watch?v=...';
			return;
		}
		videoOpen = false;
		videoUrl = '';
		applyAfterSheet((s) => insertBlock(s, u));
	}

	const enter = (fn: () => void) => (e: KeyboardEvent) => {
		if (e.key === 'Enter') {
			e.preventDefault();
			fn();
		}
	};

	// ---- The toolbar ----

	interface Tool {
		icon: ToolName;
		label: string;
		run: () => void;
	}
	const groups: { label: string; tools: Tool[] }[] = [
		{
			label: 'Text',
			tools: [
				{ icon: 'heading', label: 'Heading', run: () => apply((s) => lineButton(s, 'h2')) },
				{
					icon: 'heading-small',
					label: 'Smaller heading',
					run: () => apply((s) => lineButton(s, 'h3'))
				},
				{ icon: 'bold', label: 'Bold', run: () => apply((s) => toggleWrap(s, '**', 'bold words')) },
				{
					icon: 'italic',
					label: 'Italic',
					run: () => apply((s) => toggleWrap(s, '_', 'italic words'))
				}
			]
		},
		{
			label: 'Lists',
			tools: [
				{ icon: 'bullets', label: 'Bulleted list', run: () => apply((s) => lineButton(s, 'ul')) },
				{ icon: 'steps', label: 'Numbered steps', run: () => apply((s) => lineButton(s, 'ol')) }
			]
		},
		{
			label: 'Boxes',
			tools: [
				{ icon: 'tip', label: 'Tip', run: () => apply((s) => calloutBlock(s, 'tip')) },
				{ icon: 'careful', label: 'Careful', run: () => apply((s) => calloutBlock(s, 'warning')) },
				{
					icon: 'fix',
					label: 'If this goes wrong',
					run: () => apply((s) => calloutBlock(s, 'fix'))
				},
				{ icon: 'expand', label: 'Expandable section', run: () => apply(detailsBlock) }
			]
		},
		{
			label: 'Add',
			tools: [
				{ icon: 'link', label: 'Link', run: () => openSheet('link') },
				{ icon: 'guide', label: 'Link to a guide', run: () => openSheet('guide') },
				{ icon: 'picture', label: 'Picture', run: () => openSheet('picture') },
				{ icon: 'video', label: 'Video', run: () => openSheet('video') },
				{
					icon: 'table',
					label: 'Table',
					run: () => apply((s) => insertBlock(s, TABLE_SNIPPET, 'Heading'))
				}
			]
		},
		{
			label: 'History',
			tools: [
				{ icon: 'undo', label: 'Undo', run: () => history('undo') },
				{ icon: 'redo', label: 'Redo', run: () => history('redo') }
			]
		}
	];
</script>

<div class="ed">
	<p class="hint" id="ed-hint">
		The marks like ## and ** are how the page is laid out. Use the buttons and check the preview.
	</p>

	<div class="toolbar" role="toolbar" aria-label="Formatting">
		{#each groups as g (g.label)}
			<div class="grp" role="group" aria-label={g.label}>
				{#each g.tools as t (t.label)}
					<button type="button" class="tb" onmousedown={(e) => e.preventDefault()} onclick={t.run}>
						<ToolIcon name={t.icon} />
						<span>{t.label}</span>
					</button>
				{/each}
			</div>
		{/each}
	</div>

	<div class="tabs" role="tablist" aria-label="Write or preview">
		<button
			type="button"
			role="tab"
			id="ed-tab-write"
			aria-selected={tab === 'write'}
			aria-controls="ed-write"
			class:on={tab === 'write'}
			onclick={() => (tab = 'write')}
		>
			Write
		</button>
		<button
			type="button"
			role="tab"
			id="ed-tab-preview"
			aria-selected={tab === 'preview'}
			aria-controls="ed-preview"
			class:on={tab === 'preview'}
			onclick={() => (tab = 'preview')}
		>
			Preview
		</button>
	</div>

	<div class="split">
		<div
			class="pane"
			class:on={tab === 'write'}
			id="ed-write"
			role="tabpanel"
			aria-labelledby="ed-tab-write"
		>
			<label class="visually-hidden" for="ed-body">The guide, written in Markdown</label>
			<textarea
				bind:this={ta}
				bind:value
				id="ed-body"
				name="body"
				class="input body"
				spellcheck="true"
				aria-describedby="ed-hint"
				aria-invalid={error ? 'true' : undefined}
				onkeydown={onKey}></textarea>
			{#if error}<p class="err">{error}</p>{/if}
		</div>
		<div
			class="pane"
			class:on={tab === 'preview'}
			id="ed-preview"
			role="tabpanel"
			aria-labelledby="ed-tab-preview"
		>
			<p class="plabel" aria-hidden="true">Preview</p>
			<!-- One stop for the keyboard (it scrolls); the copy inside is for looking at, so its
			     links, ticks and picture buttons stay out of the tab order. -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div class="preview" tabindex="0" role="region" aria-label="Preview of the page">
				{#if doc.blocks.length}
					<div inert>
						<WikiBody {doc} interactive={false} />
					</div>
				{:else}
					<p class="empty">Nothing to show yet. Start writing and it appears here.</p>
				{/if}
			</div>
		</div>
	</div>
</div>

<Sheet bind:open={linkOpen} title="Add a link">
	<p class="sheet-p">
		Select the words people should click first, then press Link. Otherwise the link is added as
		"link text" for you to change.
	</p>
	<Field
		label="Web address"
		id="ed-link-url"
		placeholder="https://"
		form="ed-none"
		bind:value={linkUrl}
		error={linkErr}
		inputmode="url"
		autocomplete="off"
		onkeydown={enter(addLink)}
	/>
	{#snippet footer()}
		<Button type="button" onclick={addLink}>Add the link</Button>
		<Button type="button" variant="secondary" onclick={() => (linkOpen = false)}>Cancel</Button>
	{/snippet}
</Sheet>

<Sheet bind:open={guideOpen} title="Link to a guide">
	<Field
		label="Find a guide"
		id="ed-guide-filter"
		form="ed-none"
		bind:value={filter}
		autocomplete="off"
		onkeydown={(e: KeyboardEvent) => e.key === 'Enter' && e.preventDefault()}
	/>
	{#if shown.length}
		<ul class="pick">
			{#each shown as g (g.id)}
				<li>
					<button
						type="button"
						onclick={() => addGuideLink(g)}
						style:padding-left="{16 + g.depth * 16}px"
					>
						<span class="t">{g.title}</span>
						<span class="s">/wiki/{g.slug}</span>
					</button>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="sheet-p">No guide has that in its title.</p>
	{/if}
</Sheet>

<Sheet bind:open={pictureOpen} title="Add a picture">
	<div class="file">
		<label for="ed-pic-file" class="lbl">Choose a picture</label>
		<input
			id="ed-pic-file"
			type="file"
			accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
			form="ed-none"
			onchange={(e) => (picFile = e.currentTarget.files?.[0] ?? null)}
		/>
		<p class="sheet-p">Big photos are shrunk for you before they go up.</p>
	</div>
	<Field
		label="Describe the picture"
		id="ed-pic-alt"
		hint="A few words, for people who cannot see it. For example: The sound desk from above."
		form="ed-none"
		bind:value={picAlt}
		error={altErr}
		autocomplete="off"
		onkeydown={enter(addPicture)}
	/>
	<p class="status" role="status">{picMsg}</p>
	{#if picErr}<p class="err" role="alert">{picErr}</p>{/if}
	{#snippet footer()}
		<Button type="button" onclick={addPicture} disabled={picBusy}>
			{picBusy ? 'Adding...' : 'Add the picture'}
		</Button>
		<Button
			type="button"
			variant="secondary"
			onclick={() => (pictureOpen = false)}
			disabled={picBusy}
		>
			Cancel
		</Button>
	{/snippet}
</Sheet>

<Sheet bind:open={videoOpen} title="Add a video">
	<Field
		label="YouTube link"
		id="ed-video-url"
		hint="The video shows on its own line in the guide. People press Play to watch it."
		placeholder="https://www.youtube.com/watch?v=..."
		form="ed-none"
		bind:value={videoUrl}
		error={videoErr}
		inputmode="url"
		autocomplete="off"
		onkeydown={enter(addVideo)}
	/>
	{#snippet footer()}
		<Button type="button" onclick={addVideo}>Add the video</Button>
		<Button type="button" variant="secondary" onclick={() => (videoOpen = false)}>Cancel</Button>
	{/snippet}
</Sheet>

<style>
	.ed {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		min-width: 0;
	}
	.hint {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.toolbar {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3) var(--s-4);
		padding: var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-md);
		background: var(--sf2);
	}
	.grp {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.tb {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		padding: 0 var(--s-3);
		border: 1px solid var(--ln2);
		border-radius: var(--r-sm);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: 600;
		line-height: 1.2;
		text-align: left;
		cursor: pointer;
		transition:
			transform var(--dur-1) var(--press),
			background var(--dur-1) var(--press);
	}
	.tb:hover {
		background: var(--accbg);
	}
	.tb:active {
		transform: scale(0.97);
	}
	.tb:focus-visible,
	.tabs button:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	/* Phones: the groups flow into two columns, nothing hides. */
	@media (max-width: 480px) {
		.toolbar,
		.grp {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.toolbar {
			gap: var(--s-2);
		}
		.grp {
			display: contents;
		}
		.tb {
			padding: 6px var(--s-2);
		}
	}
	.tabs {
		display: flex;
		gap: var(--s-2);
	}
	.tabs button {
		flex: 1;
		min-height: var(--btn-h);
		border: 2px solid var(--ln2);
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-base);
		font-weight: 700;
		cursor: pointer;
		transition:
			transform var(--dur-1) var(--press),
			background var(--dur-1) var(--press);
	}
	.tabs button:active {
		transform: scale(0.97);
	}
	.tabs button.on {
		background: var(--acc);
		border-color: var(--acc);
		color: var(--sf);
	}
	.split {
		display: grid;
		gap: var(--gutter);
		min-width: 0;
	}
	.pane {
		display: none;
		min-width: 0;
	}
	.pane.on {
		display: block;
	}
	textarea.body {
		display: block;
		min-height: 60vh;
		padding: var(--s-4);
		font-size: 20px;
		line-height: 1.55;
		resize: vertical;
	}
	.plabel {
		font-size: var(--t-sm);
		font-weight: 700;
		color: var(--ink2);
		margin-bottom: var(--s-2);
	}
	.preview {
		min-height: 20rem;
		padding: var(--s-5);
		border: 1px solid var(--ln);
		border-radius: var(--r-md);
		background: var(--sf);
		overflow-wrap: anywhere;
	}
	.preview:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	.empty {
		color: var(--ink2);
	}
	.err {
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--bad);
		margin-top: var(--s-2);
	}
	@media (min-width: 1280px) {
		.tabs {
			display: none;
		}
		.split {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			align-items: start;
		}
		.pane {
			display: block;
		}
		.preview {
			position: sticky;
			top: var(--s-4);
			max-height: 80vh;
			overflow-y: auto;
		}
	}
	.sheet-p {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.status {
		font-size: var(--t-sm);
		color: var(--ink2);
		min-height: 1.4em;
	}
	.file {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.file .lbl {
		font-weight: 700;
	}
	.file input {
		font: inherit;
		font-size: var(--t-base);
		min-height: var(--btn-h);
		padding: var(--s-3);
		border: 2px dashed var(--ln2);
		border-radius: var(--r-md);
		background: var(--sf);
		color: var(--ink);
		width: 100%;
	}
	.pick {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		max-height: 50vh;
		overflow-y: auto;
	}
	.pick button {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		width: 100%;
		min-height: var(--btn-h);
		justify-content: center;
		padding: var(--s-2) var(--s-4);
		border: 1px solid var(--ln2);
		border-radius: var(--r-md);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.pick button:hover {
		background: var(--accbg);
	}
	.pick .t {
		font-weight: 700;
	}
	.pick .s {
		font-size: var(--t-sm);
		color: var(--ink2);
		overflow-wrap: anywhere;
	}
</style>
