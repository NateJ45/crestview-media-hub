<script lang="ts">
	// The one context menu's host (DESIGN.md "Context menus"), mounted once in the signed-in
	// frame. It draws whatever `ctx` holds: with a mouse or the keyboard a popover in the top
	// layer at the pointer or the focused item, kept inside the window; on touch or under 640px
	// the same list in the one `Sheet`. Same look and keys as `ui/Menu` (the button-opened menu)
	// plus type-ahead, groups with a hairline, icons, a shortcut hint and the reason an item is
	// off. Esc, a click or a right-click elsewhere, a scroll, a resize and a change of page all
	// close it, and focus goes back to the item it opened from. Rows wear `use:contextMenu`
	// (`ui/context-menu.svelte.ts`); nothing else opens it.
	import { tick } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { TYPEAHEAD_MS, placeAt, stepIndex, typeahead, type CtxItem } from '#lib/context-menu.js';
	import Icon from '../Icon.svelte';
	import EmojiGlyph from '../chat/EmojiGlyph.svelte';
	import Sheet from './Sheet.svelte';
	import { ctx, linkFallback } from './context-menu.svelte.js';

	/** false: no hub-wide link menu here (public pages, where a visitor's links stay the
	 *  browser's and only an editor's page menu opens). */
	let { links = true }: { links?: boolean } = $props();

	let list = $state<HTMLElement>();
	let sheetList = $state<HTMLElement>();
	let pos = $state({ left: 0, top: 0, origin: 'top left' });
	const menu = $derived(ctx.current);
	const icons = $derived(!!menu?.groups.some((g) => g.some((i) => i.icon || i.checked)));
	const root = () => (menu?.sheet ? sheetList : list);
	const items = () => Array.from(root()?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? []);

	// Open, or move, the popover when a menu arrives; hide it when the menu goes.
	$effect(() => {
		const el = list;
		if (!el) return;
		if (!menu || menu.sheet) {
			if (el.matches(':popover-open')) el.hidePopover();
			return;
		}
		const m = menu;
		void tick().then(() => {
			if (ctx.current !== m) return;
			if (!el.matches(':popover-open')) el.showPopover();
			// The laid-out size: a bounding box would be the opening animation's smaller one, and
			// the menu would hang off the bottom of the window by the difference.
			const p = placeAt(
				{ x: m.x, y: m.y },
				{ width: el.offsetWidth, height: el.offsetHeight },
				{ width: window.innerWidth, height: window.innerHeight }
			);
			pos = { left: p.left, top: p.top, origin: `${p.originY} ${p.originX}` };
			// A mouse opens it with nothing picked out (the list itself takes focus, so the keys
			// work at once); the keyboard starts on the first item.
			if (m.keyboard) items()[0]?.focus();
			else el.focus();
		});
	});

	afterNavigate(() => ctx.close());

	let typed = '';
	let typedAt = 0;
	function onkey(e: KeyboardEvent) {
		const els = items();
		const at = els.indexOf(document.activeElement as HTMLElement);
		const to = stepIndex(e.key, at, els.length);
		if (to !== null) {
			e.preventDefault();
			els[to].focus();
			return;
		}
		if (e.key === 'Tab' || e.key === 'Escape') {
			e.preventDefault();
			ctx.close();
			return;
		}
		if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return;
		if (e.key === ' ' && !typed) return;
		const now = Date.now();
		typed = now - typedAt > TYPEAHEAD_MS ? e.key : typed + e.key;
		typedAt = now;
		const hit = typeahead(
			els.map((x) => x.dataset.label ?? ''),
			typed,
			at
		);
		if (hit !== null) els[hit].focus();
		e.preventDefault();
	}

	async function pick(e: Event, it: CtxItem) {
		if (it.disabled) {
			e.preventDefault();
			return;
		}
		// A link is followed by the browser itself (a new tab keeps its own gesture).
		if (it.href) {
			setTimeout(() => ctx.close());
			return;
		}
		ctx.close();
		await tick();
		await it.onselect?.();
	}

	// The popover is `manual`, not `auto`: where a right-click arrives on the press (macOS,
	// Linux), the release that follows would light-dismiss an `auto` popover at once. So every
	// way out is ours: Esc, Tab, a press or a right-click elsewhere, a scroll of the row's own list, a resize, a blur.
	function away(e: Event) {
		if (!menu || menu.sheet) return;
		if (e.target instanceof Node && list?.contains(e.target)) return;
		ctx.close();
	}
	// Only a scroll that moves the row itself (its own scroller, or the page): a room filling
	// with new messages must not shut a menu that is open on the rail beside it.
	function scrolled(e: Event) {
		if (!menu || menu.sheet) return;
		const t = e.target;
		if (t instanceof Element && (list?.contains(t) || !ctx.origin || !t.contains(ctx.origin)))
			return;
		ctx.close();
	}
</script>

<svelte:window
	onresize={() => menu && !menu.sheet && ctx.close()}
	onblur={() => menu && !menu.sheet && ctx.close()}
	onscrollcapture={scrolled}
	oncontextmenucapture={away}
	oncontextmenu={(e) => links && linkFallback(e)}
	onpointerdowncapture={away}
	onkeydowncapture={(e) => {
		// Esc closes it wherever focus has gone, and closes nothing else with it.
		if (e.key !== 'Escape' || !menu || menu.sheet) return;
		e.preventDefault();
		e.stopPropagation();
		ctx.close();
	}}
/>

{#snippet rows()}
	{#each menu?.groups ?? [] as group, gi (gi)}
		{#if gi > 0}<div class="sep" role="separator"></div>{/if}
		{#snippet one(it: CtxItem, role: string)}
			<button
				{role}
				class="it rx"
				type="button"
				aria-label={it.label}
				title={it.label}
				data-label={it.label}
				tabindex="-1"
				onclick={(e: Event) => pick(e, it)}
			>
				{#if it.emoji}<EmojiGlyph value={it.emoji} />{:else if it.icon}<Icon
						name={it.icon}
						size={18}
					/>{/if}
			</button>
		{/snippet}
		{#if group.every((i) => i.emoji || i.row)}
			<div class="rxrow" role="presentation">
				{#each group as it (it.label)}{@render one(it, 'menuitem')}{/each}
			</div>
		{:else}
			{#each group as it (it.label)}
				{@const role = it.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
				<svelte:element
					this={it.href && !it.disabled ? 'a' : 'button'}
					{role}
					class="it"
					class:danger={it.danger}
					class:off={!!it.disabled}
					type={it.href && !it.disabled ? undefined : 'button'}
					href={it.disabled ? undefined : it.href}
					target={it.newTab ? '_blank' : undefined}
					rel={it.newTab ? 'noopener' : undefined}
					aria-checked={it.checked === undefined ? undefined : it.checked}
					aria-disabled={it.disabled ? 'true' : undefined}
					data-label={it.label}
					tabindex="-1"
					onclick={(e: Event) => pick(e, it)}
				>
					{#if icons}
						<span class="ic" aria-hidden="true">
							{#if it.checked}
								<Icon name="check" size={16} stroke={2.6} />
							{:else if it.icon}
								<Icon name={it.icon} size={16} />
							{/if}
						</span>
					{/if}
					<span class="txt">
						{it.label}
						{#if it.disabled}<span class="why">{it.disabled}</span>{/if}
					</span>
					{#if it.hint && !menu?.sheet}<kbd class="hint">{it.hint}</kbd>{/if}
				</svelte:element>
			{/each}
		{/if}
	{/each}
{/snippet}

<!-- The sheet's own Close, Esc, the backdrop and a drag all come back through the setter. -->
<Sheet
	bind:open={() => !!menu?.sheet, (v) => !v && menu?.sheet && ctx.close()}
	title={menu?.label ?? ''}
>
	{#if menu?.sheet}
		<div
			bind:this={sheetList}
			class="sheet-list"
			role="menu"
			aria-label={menu.label}
			tabindex="-1"
			onkeydown={onkey}
		>
			{@render rows()}
		</div>
	{/if}
</Sheet>

<div
	bind:this={list}
	class="list"
	role="menu"
	aria-label={menu?.label ?? 'Actions'}
	tabindex="-1"
	popover="manual"
	data-ctx-menu
	style:left="{pos.left}px"
	style:top="{pos.top}px"
	style:transform-origin={pos.origin}
	onkeydown={onkey}
	oncontextmenu={(e) => e.preventDefault()}
>
	{#if menu && !menu.sheet}{@render rows()}{/if}
</div>

<style>
	.list {
		position: fixed;
		inset: auto;
		margin: 0;
		padding: var(--s-1h);
		border: 0;
		border-radius: var(--r-lg);
		background: var(--sf);
		color: var(--ink);
		box-shadow: var(--e-3);
		min-width: 13rem;
		max-width: min(20rem, calc(100vw - var(--s-4)));
		max-height: calc(100dvh - var(--s-4));
		overflow: auto;
		overscroll-behavior: contain;
		outline: 0;
		opacity: 1;
		/* Opens from the pointer's corner, as `ui/Menu` opens from its button (DESIGN.md "Menus
		   and the palette open"): a spring on the scale, a plain fade, a faster exit. */
		transition:
			opacity var(--dur-1) var(--ease-out),
			transform var(--dur-2) var(--ease-spring),
			display var(--dur-2) allow-discrete,
			overlay var(--dur-2) allow-discrete;
	}
	.list:not(:popover-open) {
		opacity: 0;
		transform: scale(0.96);
		transition-duration: var(--dur-1);
		transition-timing-function: var(--ease-exit);
	}
	@starting-style {
		.list:popover-open {
			opacity: 0;
			transform: scale(0.9);
		}
	}
	.sheet-list {
		display: grid;
		gap: var(--s-1);
		outline: 0;
	}
	.sep {
		height: 1px;
		margin: var(--s-1h) var(--s-2);
		background: var(--ln);
	}
	.it {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		min-height: var(--btn-h);
		padding: var(--s-1h) var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-base);
		font-weight: var(--w-medium);
		text-align: left;
		text-decoration: none;
		cursor: pointer;
	}
	.sheet-list .it {
		min-height: var(--btn-h-lg);
		padding-inline: var(--s-4);
	}
	/* A row of quick reactions: the emoji alone, one tap each, and the whole row one tab stop away. */
	.rxrow {
		display: flex;
		gap: var(--s-1);
		padding: var(--s-1);
	}
	.it.rx {
		display: grid;
		place-items: center;
		flex: 1 1 0;
		min-width: 0;
		height: var(--btn-h);
		padding: 0;
		font-size: var(--t-lg);
	}
	.sheet-list .it.rx {
		min-height: var(--tap);
		padding: 0;
	}
	.ic {
		display: inline-flex;
		flex: none;
		width: var(--s-4);
		color: var(--ink2);
	}
	.txt {
		flex: 1;
		min-width: 0;
	}
	.why {
		display: block;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
	}
	.hint {
		flex: none;
		margin-left: var(--s-4);
		color: var(--ink3);
		font: inherit;
		font-size: var(--t-sm);
	}
	.it:hover,
	.it:focus-visible {
		background: var(--sf2);
	}
	.it:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.it.danger,
	.it.danger .ic {
		color: var(--bad);
	}
	.it.off {
		cursor: default;
	}
	.it.off:hover {
		background: transparent;
	}
	.it.off > .txt,
	.it.off > .ic {
		color: var(--ink3);
	}
	.it.off .why {
		color: var(--ink2);
	}
	@media (prefers-reduced-motion: reduce) {
		.list:not(:popover-open) {
			transform: none;
		}
		@starting-style {
			.list:popover-open {
				transform: none;
			}
		}
	}
</style>
