<script lang="ts">
	// BlockEditor, the shared body editor (src/lib/editor; the wiki's focused writing screen
	// uses it, other features can pick a subset with blocks): a sticky toolbar of worded buttons over a
	// plain textarea that grows with the text, and a preview (side by side from 1280px, the
	// parent's Preview toggle below that). The Markdown stays visible on purpose; the buttons
	// wrap the selection or drop a starter at the cursor. Edits go in with
	// execCommand('insertText') where the browser has it, so the browser's own undo keeps
	// working, and with a plain assignment where it does not. "How to write a guide" is the
	// help sheet, one click away in the toolbar (and in the parent's menu via openHelp()).
	import { onMount, tick, untrack, type Snippet } from 'svelte';
	import { Button, Field, Sheet } from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import { downsizeImage } from '#lib/editor/downsize.js';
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
	} from '#lib/editor/text.js';
	import { SHORTCUTS, isApple, shortcut } from '#lib/editor/mode.js';
	import { parseWiki } from '#lib/editor/markdown.js';
	import {
		ALL_BLOCKS,
		BLOCKS,
		type BlockId,
		type LinkChoice,
		type UploadedPicture
	} from './registry.js';
	import BlockBody from './BlockBody.svelte';
	import ToolIcon, { type ToolName } from './ToolIcon.svelte';
	import RichBody, { type RichActive, type SlashItem } from './RichBody.svelte';
	import type { Command } from 'prosemirror-state';
	// Types only: commands come through the kit RichBody loads on demand (rich/kit.ts).
	import type { Kit } from '#lib/editor/rich/kit.js';

	/** A command for the formatted editor, named through the kit. */
	type KitCommand = (k: Kit) => Command;

	let {
		value = $bindable(''),
		tab = $bindable('write'),
		mode = $bindable('rich'),
		blocks = ALL_BLOCKS,
		links,
		upload,
		maxImageBytes,
		error = null,
		lead,
		previewTitle = '',
		previewSummary = '',
		label = 'The guide',
		placeholder = 'Start writing. Use the buttons above for steps, tips and pictures.',
		hint,
		small = false,
		name = 'body'
	}: {
		value?: string;
		/** Below 1280px only one of the two shows; the parent's Preview button switches it. */
		tab?: 'write' | 'preview';
		/** 'rich': formatted as you type. 'markdown': the plain text, for pages (or people)
		 *  that need it. */
		mode?: 'rich' | 'markdown';
		/** Which blocks the toolbar and the "/" menu offer (default: all). It limits what is
		 *  offered, not what Markdown may contain. */
		blocks?: readonly BlockId[];
		/** Pages the "Link to a guide" block can pick from. Without it that block is not offered. */
		links?: LinkChoice[];
		/** The media picker hook: store one picture and say where it now lives. Throw an Error
		 *  with a plain-words message to show a problem. Without it the Picture block is not
		 *  offered. */
		upload?: (file: File) => Promise<UploadedPicture>;
		/** The server's cap for one picture, so the browser shrinks it to fit first. */
		maxImageBytes?: number;
		error?: string | null;
		/** The title and summary fields, at the top of the writing column. */
		lead?: Snippet;
		previewTitle?: string;
		previewSummary?: string;
		/** What screen readers call the writing area ("The guide", "The words"). */
		label?: string;
		/** The Markdown box's starting hint. */
		placeholder?: string;
		/** The line under the formatted writing area (default: what the "/" menu offers). */
		hint?: string;
		/** A paragraph among other fields (the page editor): a box that looks like them and is as tall
		 *  as its words, with its few buttons on one row. No More menu, guide help or reader's preview. */
		small?: boolean;
		/** The form field the Markdown is posted as. */
		name?: string;
	} = $props();
	/** Element ids are per editor, so several can sit on one form (the page editor). */
	const uid = $props.id();

	let ta = $state<HTMLTextAreaElement>();
	let doc = $state(parseWiki(untrack(() => value)));
	let apple = $state(false);

	// The preview follows what is typed, a moment after the last key.
	$effect(() => {
		const v = value;
		const t = setTimeout(() => (doc = parseWiki(v)), 150);
		return () => clearTimeout(t);
	});

	// The textarea grows with the text so the page scrolls as one and the toolbar can stay put.
	// Browsers with field-sizing do it in CSS; the rest get the height set here.
	let sizedByCss = true;
	function grow() {
		const el = ta;
		if (!el || sizedByCss) return;
		const y = window.scrollY;
		el.style.height = 'auto';
		el.style.height = `${el.scrollHeight + 4}px`;
		window.scrollTo({ top: y });
	}
	$effect(() => {
		void value;
		void tab;
		grow();
	});
	onMount(() => {
		apple = isApple(navigator.platform || navigator.userAgent);
		sizedByCss = typeof CSS !== 'undefined' && CSS.supports('field-sizing', 'content');
		grow();
		const onResize = () => grow();
		window.addEventListener('resize', onResize);
		return () => window.removeEventListener('resize', onResize);
	});

	const keys = (k: string) => shortcut(k, apple);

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

	// ---- The formatted editor ----

	let rich = $state<RichBody>();
	let active = $state<RichActive>();
	/** Why the page is in Markdown, when the editor chose it (not the person). */
	let richNote = $state('');
	const isRich = $derived(mode === 'rich');

	/** One toolbar action: a text edit for Markdown mode, a command for the formatted one. */
	function act(text: (s: TextState) => TextState, cmd: KitCommand) {
		if (isRich) rich?.run(cmd);
		else apply(text);
	}
	async function actAfterSheet(text: (s: TextState) => TextState, cmd: KitCommand) {
		if (isRich) {
			await tick();
			rich?.run(cmd);
		} else await applyAfterSheet(text);
	}

	function useMarkdown(why: string) {
		richNote = why;
		mode = 'markdown';
	}
	function switchMode() {
		menu = null;
		richNote = '';
		mode = isRich ? 'markdown' : 'rich';
		void tick().then(() => (isRich ? rich?.focus() : ta?.focus()));
	}

	function history(cmd: 'undo' | 'redo') {
		if (isRich) {
			rich?.run((k) => (cmd === 'undo' ? k.undo : k.redo));
			return;
		}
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
		} else if (k === 'k') {
			e.preventDefault();
			void openSheet('link');
		}
	}

	// ---- Sheets (link, guide link, picture, video) ----

	let linkOpen = $state(false);
	let guideOpen = $state(false);
	let pictureOpen = $state(false);
	let videoOpen = $state(false);

	function remember() {
		if (isRich) return;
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
		void actAfterSheet(
			(s) => linkAt(s, u),
			(k) => k.setLink(u)
		);
	}

	// Link to a guide
	let filter = $state('');
	const shown = $derived(
		(links ?? []).filter(
			(g) => !filter.trim() || g.title.toLowerCase().includes(filter.trim().toLowerCase())
		)
	);
	function addGuideLink(g: LinkChoice) {
		guideOpen = false;
		void actAfterSheet(
			(s) => linkAt(s, g.href, g.title),
			(k) => k.setLink(g.href, g.title)
		);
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
			const { file, note } = await downsizeImage(picFile, maxImageBytes);
			picMsg = `${note} Uploading...`;
			if (!upload) throw new Error('Pictures cannot be added here.');
			const up = await upload(file);
			const md = imageMarkdown(alt, up.src);
			pictureOpen = false;
			picFile = null;
			picAlt = '';
			picMsg = '';
			void actAfterSheet(
				(s) => insertBlock(s, md),
				(k) => k.insertImage(up.src, alt)
			);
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
		const v = parseWiki(u).blocks[0];
		void actAfterSheet(
			(s) => insertBlock(s, u),
			(k) => (v?.t === 'video' ? k.insertVideo(v.id) : k.setLink(u))
		);
	}

	const enter = (fn: () => void) => (e: KeyboardEvent) => {
		if (e.key === 'Enter') {
			e.preventDefault();
			fn();
		}
	};

	// ---- The toolbar ----
	// where: 'all' always shows; 'wide' only from 700px (on phones it is in More); 'menu'
	// lives in a menu at every width. Phones get Bold, Italic, Link, Picture and More.

	interface Tool {
		id: string;
		icon: ToolName;
		label: string;
		/** Shorter word on the toolbar itself (the menu and tooltip use `label`). */
		short?: string;
		key?: string;
		run: () => void;
	}
	/** What each registry block does: a Markdown edit and a formatted-mode command. */
	const RUN: Record<BlockId, () => void> = {
		heading: () =>
			act(
				(s) => lineButton(s, 'h2'),
				(k) => k.toggleHeading(2)
			),
		small: () =>
			act(
				(s) => lineButton(s, 'h3'),
				(k) => k.toggleHeading(3)
			),
		bold: () =>
			act(
				(s) => toggleWrap(s, '**', 'bold words'),
				(k) => k.toggleBold
			),
		italic: () =>
			act(
				(s) => toggleWrap(s, '_', 'italic words'),
				(k) => k.toggleItalic
			),
		bullets: () =>
			act(
				(s) => lineButton(s, 'ul'),
				(k) => k.toggleList('bullet')
			),
		steps: () =>
			act(
				(s) => lineButton(s, 'ol'),
				(k) => k.toggleList('ordered')
			),
		link: () => openSheet('link'),
		picture: () => openSheet('picture'),
		tip: () =>
			act(
				(s) => calloutBlock(s, 'tip'),
				(k) => k.setBox('tip')
			),
		careful: () =>
			act(
				(s) => calloutBlock(s, 'warning'),
				(k) => k.setBox('warning')
			),
		fix: () =>
			act(
				(s) => calloutBlock(s, 'fix'),
				(k) => k.setBox('fix')
			),
		expand: () => act(detailsBlock, (k) => k.setDetails),
		guide: () => openSheet('guide'),
		video: () => openSheet('video'),
		table: () =>
			act(
				(s) => insertBlock(s, TABLE_SNIPPET, 'Heading'),
				(k) => k.insertTable()
			),
		note: () =>
			act(
				(s) => calloutBlock(s, 'note'),
				(k) => k.setBox('note')
			),
		line: () =>
			act(
				(s) => insertBlock(s, '---'),
				(k) => k.insertRule
			),
		undo: () => history('undo'),
		redo: () => history('redo')
	};
	const T = Object.fromEntries(BLOCKS.map((b) => [b.id, { ...b, run: RUN[b.id] }])) as Record<
		BlockId,
		Tool
	>;
	/** Offered here: asked for in `blocks`, and its hook (upload, links) is there. */
	const offered = (id: BlockId) =>
		blocks.includes(id) && (id !== 'picture' || !!upload) && (id !== 'guide' || !!links);
	const offer = (list: Tool[]) => list.filter((t) => offered(t.id as BlockId));

	/** Is this button on where the cursor is (formatted mode only)? */
	function pressed(id: string): boolean | undefined {
		if (!isRich || !active) return undefined;
		const a = active;
		const on: Record<string, boolean> = {
			heading: a.heading === 2,
			small: a.heading === 3,
			bold: a.bold,
			italic: a.italic,
			bullets: a.list === 'bullet',
			steps: a.list === 'ordered',
			link: !!a.link
		};
		return id in on ? on[id] : undefined;
	}

	/** The "/" menu: every block, found by its name or a word people might use. */
	const SLASH: SlashItem[] = $derived(
		BLOCKS.filter((b) => b.keywords && offered(b.id)).map((b) => ({
			...T[b.id],
			words: b.keywords
		}))
	);

	const T_TABLE: Tool[] = [
		{
			id: 'row',
			icon: 'row',
			label: 'Add a row',
			run: () => rich?.run((k) => k.tableCommands.addRow)
		},
		{
			id: 'col',
			icon: 'column',
			label: 'Add a column',
			run: () => rich?.run((k) => k.tableCommands.addColumn)
		},
		{
			id: 'xrow',
			icon: 'row',
			label: 'Remove row',
			run: () => rich?.run((k) => k.tableCommands.removeRow)
		},
		{
			id: 'xcol',
			icon: 'column',
			label: 'Remove column',
			run: () => rich?.run((k) => k.tableCommands.removeColumn)
		},
		{
			id: 'xtable',
			icon: 'table',
			label: 'Remove table',
			run: () => rich?.run((k) => k.tableCommands.removeTable)
		}
	];
	const BAR_ALL: { tool: Tool; wide?: boolean; gap?: boolean }[] = [
		{ tool: T.heading, wide: true },
		{ tool: T.bold },
		{ tool: T.italic },
		{ tool: T.bullets, wide: true, gap: true },
		{ tool: T.steps, wide: true },
		{ tool: T.link, gap: true },
		{ tool: T.picture }
	];
	const BAR = $derived(BAR_ALL.filter((b) => offered(b.tool.id as BlockId)));
	const BOXES = $derived(offer([T.tip, T.careful, T.fix, T.note, T.expand]));
	/** In More on phones only (wide screens have them on the bar or in Boxes). */
	const PHONE_MORE = $derived([...offer([T.heading, T.bullets, T.steps]), ...BOXES]);
	const MORE = $derived(offer([T.small, T.guide, T.video, T.table, T.line, T.undo, T.redo]));
	/** On the small box's one row, where there is no More to keep them in. */
	const SMALL_END = $derived(small ? offer([T.undo, T.redo]) : []);

	const tipFor = (t: Tool) => (t.key ? `${t.label} (${keys(t.key)})` : t.label);

	// ---- Menus (Boxes, More): a button and a list, closed by Esc, a click outside or a pick ----

	let menu = $state<'boxes' | 'more' | null>(null);
	let barEl = $state<HTMLElement>();
	async function toggleMenu(which: 'boxes' | 'more') {
		menu = menu === which ? null : which;
		if (menu) {
			await tick();
			barEl?.querySelector<HTMLButtonElement>(`[data-menu="${menu}"] [role="menuitem"]`)?.focus();
		}
	}
	function pick(t: Tool) {
		const was = menu;
		menu = null;
		t.run();
		if (was && !isRich && !['link', 'picture', 'guide', 'video'].includes(t.id)) ta?.focus();
	}
	function menuKeys(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			e.preventDefault();
			const was = menu;
			menu = null;
			barEl?.querySelector<HTMLButtonElement>(`[data-opens="${was}"]`)?.focus();
			return;
		}
		if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
		e.preventDefault();
		const items = [
			...(e.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('[role="menuitem"]')
		].filter((b) => b.offsetParent !== null);
		const i = items.indexOf(document.activeElement as HTMLButtonElement);
		const next =
			e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
		items[next]?.focus();
	}
	function outside(e: PointerEvent) {
		if (menu && barEl && !barEl.contains(e.target as Node)) menu = null;
	}

	// ---- How to write a guide ----

	let helpOpen = $state(false);
	/** Opens the help sheet (the parent's menu calls this too). */
	export function openHelp() {
		remember();
		menu = null;
		helpOpen = true;
	}
	function helpAdd(fn: (s: TextState) => TextState, cmd: KitCommand) {
		helpOpen = false;
		void actAfterSheet(fn, cmd);
	}
	async function helpPicture() {
		helpOpen = false;
		await tick();
		pictureOpen = true;
	}
</script>

<svelte:window onpointerdown={outside} />

<div class="ed" class:small class:invalid={small && !!error} class:previewing={tab === 'preview'}>
	<div class="tools" bind:this={barEl}>
		<div class="toolbar" role="toolbar" aria-label="Formatting" data-tour="editor-toolbar">
			{#each BAR as b (b.tool.id)}
				{#if b.gap}<span class="sep" aria-hidden="true"></span>{/if}
				<button
					type="button"
					class="tb"
					class:wide={b.wide && !small}
					data-id={b.tool.id}
					aria-pressed={pressed(b.tool.id)}
					data-tip={tipFor(b.tool)}
					aria-keyshortcuts={b.tool.key
						? `${apple ? 'Meta' : 'Control'}+${b.tool.key.toUpperCase()}`
						: undefined}
					onmousedown={(e) => e.preventDefault()}
					onclick={b.tool.run}
				>
					<ToolIcon name={b.tool.icon} />
					<span class="tw">{b.tool.short ?? b.tool.label}</span>
				</button>
			{/each}

			{#each SMALL_END as t, i (t.id)}
				<button
					type="button"
					class="tb end"
					class:first={i === 0}
					data-tip={tipFor(t)}
					onmousedown={(e) => e.preventDefault()}
					onclick={t.run}
				>
					<ToolIcon name={t.icon} />
					<span class="tw">{t.label}</span>
				</button>
			{/each}

			{#if BOXES.length}
				<span class="sep wide" aria-hidden="true"></span>
				<div class="mwrap wide">
					<button
						type="button"
						class="tb"
						data-opens="boxes"
						aria-haspopup="menu"
						aria-expanded={menu === 'boxes'}
						onmousedown={(e) => e.preventDefault()}
						onclick={() => toggleMenu('boxes')}
					>
						<ToolIcon name="tip" />
						<span class="tw">Boxes</span>
						<span class="chev" aria-hidden="true"><Icon name="chevron" size={16} /></span>
					</button>
					{#if menu === 'boxes'}
						<div
							class="menu"
							role="menu"
							aria-label="Boxes"
							data-menu="boxes"
							tabindex="-1"
							onkeydown={menuKeys}
						>
							{#each BOXES as t (t.id)}
								<button
									type="button"
									role="menuitem"
									onmousedown={(e) => e.preventDefault()}
									onclick={() => pick(t)}
								>
									<ToolIcon name={t.icon} /><span>{t.label}</span>
								</button>
							{/each}
						</div>
					{/if}
				</div>
			{/if}

			{#if !small}<div class="mwrap">
					<button
						type="button"
						class="tb"
						data-opens="more"
						aria-haspopup="menu"
						aria-expanded={menu === 'more'}
						onmousedown={(e) => e.preventDefault()}
						onclick={() => toggleMenu('more')}
					>
						<Icon name="menu" size={22} />
						<span class="tw">More</span>
						<span class="chev" aria-hidden="true"><Icon name="chevron" size={16} /></span>
					</button>
					{#if menu === 'more'}
						<div
							class="menu more"
							role="menu"
							aria-label="More"
							data-menu="more"
							tabindex="-1"
							onkeydown={menuKeys}
						>
							{#each PHONE_MORE as t (t.id)}
								<button
									type="button"
									role="menuitem"
									class="phone"
									onmousedown={(e) => e.preventDefault()}
									onclick={() => pick(t)}
								>
									<ToolIcon name={t.icon} /><span>{t.label}</span>
								</button>
							{/each}
							{#each MORE as t (t.id)}
								<button
									type="button"
									role="menuitem"
									onmousedown={(e) => e.preventDefault()}
									onclick={() => pick(t)}
								>
									<ToolIcon name={t.icon} /><span>{t.label}</span>
									{#if t.key}<kbd>{keys(t.key)}</kbd>{/if}
								</button>
							{/each}
							<button type="button" role="menuitem" class="phone in-column" onclick={openHelp}>
								<Icon name="bulb" size={22} /><span>How to write a guide</span>
							</button>
							<button type="button" role="menuitem" onclick={switchMode}>
								<ToolIcon name="markdown" />
								<span>{isRich ? 'Show the Markdown' : 'Back to the formatted view'}</span>
							</button>
						</div>
					{/if}
				</div>

				<button
					type="button"
					class="tb help wide"
					data-tip="Steps, tips, warnings and pictures"
					onclick={openHelp}
				>
					<Icon name="help" size={22} />
					<span class="tw">
						<span class="long">How to write</span><span class="short">Help</span>
					</span>
				</button>{/if}
		</div>
		{#if isRich && active && (active.table || active.link)}
			<div class="context" role="toolbar" aria-label={active.table ? 'Table' : 'Link'}>
				{#if active.link}
					<span class="ctx-what">
						Link to <span class="ctx-href">{active.link}</span>
					</span>
					<button
						type="button"
						class="tb"
						onmousedown={(e) => e.preventDefault()}
						onclick={() => {
							linkUrl = active?.link ?? '';
							void openSheet('link');
						}}
					>
						<ToolIcon name="link" /><span class="tw">Change link</span>
					</button>
					<button
						type="button"
						class="tb"
						onmousedown={(e) => e.preventDefault()}
						onclick={() => rich?.run((k) => k.removeLink)}
					>
						<ToolIcon name="unlink" /><span class="tw">Remove link</span>
					</button>
				{/if}
				{#if active.table}
					<span class="ctx-what">Table</span>
					{#each T_TABLE as t (t.id)}
						<button
							type="button"
							class="tb"
							class:quiet={t.id.startsWith('x')}
							onmousedown={(e) => e.preventDefault()}
							onclick={t.run}
						>
							<ToolIcon name={t.icon} /><span class="tw">{t.label}</span>
						</button>
					{/each}
				{/if}
			</div>
		{/if}
	</div>

	<div class="split" class:rich={isRich} data-tour="editor-body">
		<div class="pane write" id="{uid}-write">
			{@render lead?.()}
			{#if richNote}
				<p class="mdnote" role="status">
					<Icon name="info" size={20} />
					<span>{richNote}</span>
				</p>
			{/if}
			{#if small && !isRich}
				<button type="button" class="tb" onclick={switchMode}>
					<ToolIcon name="markdown" /><span>Back to the formatted view</span>
				</button>
			{/if}
			{#if isRich}
				<input type="hidden" {name} {value} />
				<RichBody
					bind:this={rich}
					bind:value
					bind:active
					items={SLASH}
					describedby="{uid}-hint"
					invalid={!!error}
					{label}
					onunsafe={useMarkdown}
					onlinkkey={() => void openSheet('link')}
				/>
			{:else}
				<label class="visually-hidden" for="{uid}-body">{label}, written in Markdown</label>
				<textarea
					bind:this={ta}
					bind:value
					id="{uid}-body"
					{name}
					class="body"
					spellcheck="true"
					{placeholder}
					aria-describedby="{uid}-hint"
					aria-invalid={error ? 'true' : undefined}
					onkeydown={onKey}></textarea>
			{/if}
			{#if error}<p class="err">{error}</p>{/if}
			<p class="hint" class:visually-hidden={small} id="{uid}-hint">
				{#if isRich && hint}
					{hint}
				{:else if isRich && SLASH.length}
					Type / on a new line to add a step list, a tip box, a table or a picture.
				{:else if isRich}
					Select some words, then press Bold, Italic or Link.
				{:else}
					Marks like ## and ** lay the page out. Use the buttons, then check the preview.
				{/if}
			</p>
		</div>
		{#if !small}<div class="pane prev" id="{uid}-preview">
				<p class="plabel" aria-hidden="true">
					<Icon name="book" size={18} /> Preview: how the team sees it
				</p>
				<!-- One stop for the keyboard (it scrolls); the copy inside is for looking at, so its
			     links, ticks and picture buttons stay out of the tab order. -->
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<div class="preview" tabindex="0" role="region" aria-label="Preview of the page">
					<div inert>
						<p class="ptitle">{previewTitle || 'Untitled guide'}</p>
						{#if previewSummary}<p class="plede">{previewSummary}</p>{/if}
						{#if doc.blocks.length}
							<BlockBody {doc} interactive={false} places={false} />
						{:else}
							<p class="empty">Nothing to show yet. Start writing and it appears here.</p>
						{/if}
					</div>
				</div>
			</div>{/if}
	</div>
</div>

<Sheet bind:open={helpOpen} side="right" title="How to write a guide">
	<p class="sheet-p">
		Write it the way you would explain it standing at the desk: short lines, one action at a time.
		Each box below has a button that puts it in for you, where your cursor was. You can also type /
		on a new line and pick from the list.
	</p>
	<ol class="howto">
		<li>
			<h3><ToolIcon name="steps" /> Steps</h3>
			<p>
				One action per line, starting with a doing word: Turn on, Press, Check. People tick them off
				as they go.
			</p>
			<pre aria-hidden="true">1. Turn on the sound desk.
2. Press the green button.</pre>
			<Button
				type="button"
				variant="secondary"
				onclick={() =>
					helpAdd(
						(s) => lineButton(s, 'ol'),
						(k) => k.toggleList('ordered')
					)}
			>
				Add steps
			</Button>
		</li>
		<li>
			<h3><ToolIcon name="tip" /> Tip</h3>
			<p>Something that makes the job easier, but is not needed.</p>
			<Button
				type="button"
				variant="secondary"
				onclick={() =>
					helpAdd(
						(s) => calloutBlock(s, 'tip'),
						(k) => k.setBox('tip')
					)}
			>
				Add a tip
			</Button>
		</li>
		<li>
			<h3><ToolIcon name="careful" /> Careful</h3>
			<p>
				Something that can go badly wrong if it is missed. Keep it to one or two lines so it stands
				out.
			</p>
			<Button
				type="button"
				variant="secondary"
				onclick={() =>
					helpAdd(
						(s) => calloutBlock(s, 'warning'),
						(k) => k.setBox('warning')
					)}
			>
				Add a careful box
			</Button>
		</li>
		<li>
			<h3><ToolIcon name="fix" /> If this goes wrong</h3>
			<p>What people see or hear, then what to do about it. Search finds these first.</p>
			<Button
				type="button"
				variant="secondary"
				onclick={() =>
					helpAdd(
						(s) => calloutBlock(s, 'fix'),
						(k) => k.setBox('fix')
					)}
			>
				Add an "if this goes wrong" box
			</Button>
		</li>
		<li>
			<h3><ToolIcon name="picture" /> A picture</h3>
			<p>
				Press Picture, choose a photo and describe it in a few words. Big photos are shrunk for you.
				Two or three pictures in a row show side by side.
			</p>
			<Button type="button" variant="secondary" onclick={helpPicture}>Add a picture</Button>
		</li>
	</ol>
	<h3 class="keys-h">Keyboard shortcuts</h3>
	<dl class="keys">
		{#each SHORTCUTS as s (s.key)}
			<div>
				<dt>{s.label}</dt>
				<dd><kbd>{keys(s.key)}</kbd></dd>
			</div>
		{/each}
	</dl>
</Sheet>

<Sheet bind:open={linkOpen} title="Add a link">
	<p class="sheet-p">
		Select the words people should click first, then press Link. Otherwise the link is added as
		"link text" for you to change.
	</p>
	<Field
		label="Web address"
		id="{uid}-link-url"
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
		id="{uid}-guide-filter"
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
						style:padding-left="{16 + (g.depth ?? 0) * 16}px"
					>
						<span class="t">{g.title}</span>
						<span class="s">{g.href}</span>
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
		<label for="{uid}-pic-file" class="lbl">Choose a picture</label>
		<input
			id="{uid}-pic-file"
			type="file"
			accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
			form="ed-none"
			onchange={(e) => (picFile = e.currentTarget.files?.[0] ?? null)}
		/>
		<p class="sheet-p">Big photos are shrunk for you before they go up.</p>
	</div>
	<Field
		label="Describe the picture"
		id="{uid}-pic-alt"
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
		id="{uid}-video-url"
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
	/* --fx-top: height of the parent's slim bar, so the toolbar sticks just under it. */
	.ed {
		--tools-h: 61px;
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.tools {
		/* The toolbar tightens by its own width (a side panel beside it narrows it on a wide screen). */
		container: tools / inline-size;
		position: sticky;
		top: var(--fx-top, 0px);
		z-index: var(--z-sticky);
		background: var(--bg);
		border-bottom: 1px solid var(--ln);
		/* A hidden tooltip at the row's end must never widen the page. */
		overflow-x: clip;
	}
	.toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: var(--s-1);
		max-width: 96rem;
		margin-inline: auto;
		padding: var(--s-2) var(--gutter);
	}
	.sep {
		width: 1px;
		height: 28px;
		margin-inline: var(--s-1);
		background: var(--ln2);
	}
	.tb {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		padding: 0 var(--s-3);
		border: 1px solid transparent;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		cursor: pointer;
		transition:
			transform var(--dur-1) var(--press),
			background var(--dur-1) var(--press),
			border-color var(--dur-1) var(--press);
	}
	.tb:hover,
	.tb[aria-expanded='true'] {
		background: var(--accbg);
		border-color: var(--ln);
	}
	.tb:active {
		transform: scale(0.97);
	}
	.tb:focus-visible,
	.menu button:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.chev {
		display: inline-flex;
		transform: rotate(90deg);
		color: var(--ink2);
		transition: transform var(--dur-2) var(--ease-out);
	}
	.tb[aria-expanded='true'] .chev {
		transform: rotate(-90deg);
	}
	/* Tooltips with the shortcut: after a short pause on hover, at once on keyboard focus. */
	.tb[data-tip]::after {
		content: attr(data-tip);
		position: absolute;
		left: 50%;
		top: calc(100% + var(--s-1h));
		z-index: var(--z-menu);
		padding: var(--s-1h) var(--s-2h);
		border-radius: var(--r-sm);
		background: var(--chrome);
		color: var(--white);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		white-space: nowrap;
		pointer-events: none;
		opacity: 0;
		transform: translate(-50%, -4px);
		transition:
			opacity var(--dur-2) var(--ease-out),
			transform var(--dur-2) var(--ease-out);
	}
	@media (hover: hover) {
		.tb[data-tip]:hover::after {
			opacity: 1;
			transform: translate(-50%, 0);
			transition-delay: 450ms;
		}
	}
	.tb[data-tip]:focus-visible::after {
		opacity: 1;
		transform: translate(-50%, 0);
	}
	/* The last button's tooltip opens leftwards so it stays on screen. */
	.tb.help::after {
		left: auto;
		right: 0;
		transform: translateY(-4px);
	}
	@media (hover: hover) {
		.tb.help:hover::after {
			transform: none;
		}
	}
	.tb.help:focus-visible::after {
		transform: none;
	}
	.mwrap {
		position: relative;
	}
	.short {
		display: none;
	}
	/* Laptop widths: a little tighter so the whole toolbar stays on one row. */
	@media (min-width: 720px) and (max-width: 1279.98px) {
		.tb {
			padding: 0 var(--s-2);
		}
		.sep {
			margin-inline: 0;
		}
		.long {
			display: none;
		}
		.short {
			display: inline;
		}
	}
	/* The same tightening wherever the toolbar itself is narrow, so its last button never drops
	   to a row of its own beside the editor's side panel. */
	@container tools (max-width: 72rem) /* raw-ok: the width the full toolbar needs */ {
		.tb {
			padding: 0 var(--s-2);
		}
		.sep {
			margin-inline: 0;
		}
		.long {
			display: none;
		}
		.short {
			display: inline;
		}
	}
	/* Beside a details panel the row is narrower still: Help keeps its icon, tooltip and name,
	   and gives up its word rather than drop to a row of its own. */
	@container tools (min-width: 45rem) and (max-width: 56rem) /* raw-ok: the toolbar without Help's word */ {
		.tb.help .short {
			position: absolute;
			inline-size: 1px; /* raw-ok: visually hidden, still the button's name */
			block-size: 1px; /* raw-ok: visually hidden */
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
	}
	/* In a reading column ("Edit this guide" on the guide) the icons everyone knows keep their
	   tooltip and name and give up their word, so the whole toolbar is one row. Picture, Boxes and
	   More keep theirs: those are the ones a leader looks for. Help is in More, as on a phone. */
	@container tools (min-width: 34rem) and (max-width: 44.99rem) /* raw-ok: a reading column */ {
		.ed:not(.small) .toolbar > .tb:not([data-id='picture']) .tw {
			position: absolute;
			inline-size: 1px; /* raw-ok: visually hidden, still the button's name */
			block-size: 1px; /* raw-ok: visually hidden */
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		.tb.help {
			display: none;
		}
		.menu .phone.in-column {
			display: flex;
		}
	}
	.menu {
		position: absolute;
		top: calc(100% + var(--s-1h));
		left: 0;
		z-index: var(--z-menu);
		display: flex;
		flex-direction: column;
		min-width: 16rem;
		padding: var(--s-2);
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: var(--e-3);
		animation: menu-in var(--dur-2) var(--ease-out);
	}
	.menu.more {
		left: auto;
		right: 0;
	}
	@keyframes menu-in {
		from {
			opacity: 0;
			transform: translateY(-4px);
		}
	}
	.menu button {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--tap);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-base);
		text-align: left;
		cursor: pointer;
	}
	.menu button:hover {
		background: var(--accbg);
	}
	.menu kbd,
	.keys kbd {
		margin-left: auto;
		padding: var(--s-h) var(--s-2);
		border: 1px solid var(--ln2);
		border-radius: var(--r-xs);
		background: var(--sf2);
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-sm);
	}
	.menu .phone {
		display: none;
	}

	/* Phones: Bold, Italic, Link, Picture, More, each as an icon over its word. */
	@media (max-width: 719.98px) {
		.ed {
			--tools-h: 69px;
		}
		.wide,
		.sep {
			display: none !important;
		}
		.toolbar {
			display: grid;
			grid-template-columns: repeat(5, minmax(0, 1fr));
			gap: var(--s-1);
			padding: var(--s-1) var(--s-2);
		}
		.mwrap {
			position: static;
			display: grid;
		}
		.tb {
			flex-direction: column;
			justify-content: center;
			gap: var(--s-h);
			min-height: 56px;
			padding: var(--s-1) var(--s-h);
		}
		.tb::after,
		.chev {
			display: none;
		}
		.menu,
		.menu.more {
			left: var(--s-2);
			right: var(--s-2);
			top: calc(100% + var(--s-h));
			min-width: 0;
			max-height: 60dvh;
			overflow-y: auto;
		}
		.menu .phone {
			display: flex;
		}
	}

	/* ---- Writing column and preview ---- */
	.split {
		display: grid;
		justify-content: center;
		grid-template-columns: minmax(0, 46rem);
		gap: var(--s-8);
		padding: var(--s-6) var(--gutter) var(--s-16);
		min-width: 0;
	}
	.pane {
		min-width: 0;
	}
	.ed.previewing .write,
	.ed:not(.previewing) .prev {
		display: none;
	}
	textarea.body {
		display: block;
		width: 100%;
		min-height: 50vh;
		field-sizing: content;
		padding: var(--s-2) 0;
		border: 0;
		border-radius: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-md);
		line-height: var(--lh-read);
		resize: none;
		overflow: hidden;
		outline: none;
		scroll-margin-top: calc(var(--fx-top, 0px) + var(--tools-h) + 16px);
	}
	textarea.body::placeholder {
		color: var(--ink3);
	}
	textarea.body[aria-invalid='true'] {
		box-shadow: inset 3px 0 0 var(--bad);
		padding-left: var(--s-3);
	}
	.hint {
		margin-top: var(--s-4);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.plabel {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
		margin-bottom: var(--s-3);
	}
	.preview {
		padding: var(--s-6);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
		overflow-wrap: anywhere;
	}
	.preview:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	.ptitle {
		font-size: var(--t-2xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-head);
	}
	.plede {
		margin-top: var(--s-2);
		margin-bottom: var(--s-5);
		font-size: var(--t-md);
		color: var(--ink2);
	}
	.empty {
		margin-top: var(--s-4);
		color: var(--ink2);
	}
	.err {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--bad);
		margin-top: var(--s-2);
	}
	@media (max-width: 719.98px) {
		.split {
			padding-top: var(--s-4);
		}
		.preview {
			padding: var(--s-4);
		}
	}
	/* Side by side from 1280px: write on the left, the preview stays in view on the right. */
	@media (min-width: 1280px) {
		.split {
			grid-template-columns: minmax(0, 46rem) minmax(0, 46rem);
			align-items: start;
		}
		.ed.previewing .write,
		.ed:not(.previewing) .prev {
			display: block;
		}
		.prev {
			position: sticky;
			top: calc(var(--fx-top, 0px) + var(--tools-h) + var(--s-4));
		}
		.preview {
			max-height: calc(100dvh - var(--fx-top, 0px) - var(--tools-h) - 88px);
			overflow-y: auto;
		}
	}

	/* ---- How to write a guide ---- */
	.howto {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.howto li {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-2);
		padding: var(--s-4);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.howto h3,
	.keys-h {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-md);
		font-weight: var(--w-bold);
	}
	.howto p {
		font-size: var(--t-base);
		color: var(--ink2);
	}
	.howto pre {
		margin: 0;
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf);
		font-size: var(--t-sm);
		white-space: pre-wrap;
	}
	.keys {
		margin: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
		gap: var(--s-2);
	}
	.keys div {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--tap);
		padding: 0 var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
	}
	.keys dd {
		margin: 0 0 0 auto;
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
		gap: var(--s-1h);
	}
	.file .lbl {
		font-weight: var(--w-bold);
	}
	.file input {
		font: inherit;
		font-size: var(--t-base);
		min-height: var(--btn-h);
		padding: var(--s-3);
		border: 2px dashed var(--ln2);
		border-radius: var(--r-sm);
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
		border-radius: var(--r-sm);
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
		font-weight: var(--w-bold);
	}
	.pick .s {
		font-size: var(--t-sm);
		color: var(--ink2);
		overflow-wrap: anywhere;
	}
	/* ---- Formatted mode ---- */
	.tb[aria-pressed='true'] {
		background: var(--accbg);
		border-color: var(--acc);
		color: var(--acc);
	}
	.context {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: var(--s-1);
		max-width: 96rem;
		margin-inline: auto;
		padding: 0 var(--gutter) var(--s-2);
		animation: menu-in var(--dur-2) var(--ease-out);
	}
	.ctx-what {
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
		margin-right: var(--s-2);
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.ctx-href {
		font-weight: var(--w-regular);
	}
	.tb.quiet {
		color: var(--ink2);
	}
	.mdnote {
		display: flex;
		align-items: flex-start;
		gap: var(--s-2);
		margin: var(--s-4) 0;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--skybg);
		color: var(--ink);
		font-size: var(--t-base);
	}
	@media (prefers-reduced-motion: reduce) {
		.context {
			animation: none;
		}
	}
	/* The formatted view is its own preview: one column at every width, and Preview (the
	   parent's button) swaps to the reader's copy when someone wants to check. */
	@media (min-width: 1280px) {
		.split.rich {
			grid-template-columns: minmax(0, 46rem);
		}
		.ed.previewing .split.rich .write,
		.ed:not(.previewing) .split.rich .prev {
			display: none;
		}
	}

	/* ---- The small box: a paragraph among other fields, drawn as one of them (.input) ---- */
	.ed.small {
		border: 1px solid var(--ctl);
		border-radius: var(--r-sm);
		background: var(--field);
		box-shadow: var(--ctl-drop);
		transition: border-color var(--dur-1) var(--press);
	}
	.ed.small:hover {
		border-color: var(--ink2);
	}
	.ed.small:focus-within {
		border-color: var(--acc);
		outline: 2px solid var(--acc);
		outline-offset: 0;
	}
	.ed.small.invalid {
		border-color: var(--bad);
	}
	.small .tools {
		position: relative;
		top: auto;
		background: transparent;
	}
	.small .toolbar {
		flex-wrap: nowrap;
		justify-content: flex-start;
		gap: var(--s-h);
		padding: var(--s-1);
	}
	/* Undo and Redo keep to the far end, as their icons: everyone knows them. Phones keep the word
	   under each icon, like every other button there. */
	@media (min-width: 720px) {
		.small .tb.end {
			flex: none;
			justify-content: center;
			width: var(--tap);
			padding: 0;
			color: var(--ink2);
		}
		.small .tb.end.first {
			margin-left: auto;
		}
		.small .tb.end .tw {
			position: absolute;
			inline-size: 1px; /* raw-ok: visually hidden, still the button's name */
			block-size: 1px; /* raw-ok: visually hidden */
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		/* The tooltip opens leftwards, so it stays inside the box. */
		.small .tb.end::after {
			left: auto;
			right: 0;
			transform: translateY(-4px);
		}
		.small .tb.end:focus-visible::after,
		.small .tb.end:hover::after {
			transform: none;
		}
	}
	/* The page editor's panel at its narrowest (a 1024px window): a little tighter, or Redo is cut. */
	@container tools (max-width: 21rem) /* raw-ok: the width the five buttons need */ {
		.small .tb {
			padding-inline: var(--s-1);
		}
	}
	.small .split,
	.small .split.rich {
		grid-template-columns: minmax(0, 1fr);
		padding: 0;
	}
	.small .write {
		display: block;
		padding: var(--s-3) var(--s-4);
	}
	.small textarea.body,
	.small .write :global(.rx-doc) {
		min-height: 6rem;
		padding: 0;
		font-size: var(--t-base);
		line-height: var(--lh-body);
	}
	/* While the formatted view loads, its line takes the height the words will have. */
	.small .write :global(.loading) {
		min-height: 6rem;
		padding: 0;
	}
	.small .mdnote {
		margin: 0 0 var(--s-3);
		font-size: var(--t-sm);
	}
	.small .context {
		padding-inline: var(--s-2);
	}
</style>
