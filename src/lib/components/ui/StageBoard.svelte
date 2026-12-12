<script lang="ts" generics="T extends BoardCard">
	// A kanban: one column per stage, cards you move between them. Three ways to move, all
	// always there (WCAG 2.2 2.5.7): drag with a mouse or pen, press and hold then drag on a
	// touch screen, or open the "Move" menu on the card (keyboard: Tab to it, Enter, arrows).
	// A move shows at once and is put back, with a worded error, if saving fails. Targets the
	// rule forbids are dimmed while dragging and are not in the menu. Under 720px one stage
	// shows at a time behind a strip of stage names with counts; cards move through the menu.
	// With `undo` (any-to-any boards) a move happens at once and a toast says "Sam moved to
	// Contacted." with Undo, which moves the card back through the same `onmove`; boards whose
	// moves cannot go back keep `confirm` instead.
	// The rules are pure code in #lib/stage-board.ts (tested).
	import type { Snippet } from 'svelte';
	import { onMount } from 'svelte';
	import {
		groupByStage,
		movedWords,
		runMove,
		targetsFor,
		withOverrides,
		type BoardCard,
		type CanMove,
		type Overrides,
		type Stage
	} from '#lib/stage-board.js';
	import { toast } from '#lib/toast.svelte.js';
	import { cardCrossfade, listFlip, prefersReducedMotion } from '#lib/motion.js';
	import IconTile from './IconTile.svelte';
	import { sem as lookup } from '#lib/semantics.js';
	import Menu from './Menu.svelte';
	import { contextMenu } from './context-menu.svelte.js';
	import type { CtxSpec } from '#lib/context-menu.js';
	import Segmented from './Segmented.svelte';

	let {
		stages,
		cards,
		card,
		canMove = () => true,
		onmove,
		confirm,
		undo = false,
		cardLabel,
		cardmenu,
		label,
		empty = 'Nothing here',
		nothingYet,
		filter,
		onshown,
		tour,
		fit = false
	}: {
		/** A board that is the whole page (media requests): from 1024px the columns share the
		 *  width, never scrolling sideways while they fit, and a folded stage is a slim rail;
		 *  below 1024px one stage shows at a time (a tablet in portrait gets the phone's strip,
		 *  not half a board). */
		fit?: boolean;
		/** A `data-tour` key (#lib/tours). */
		tour?: string;
		stages: Stage[];
		cards: T[];
		/** Draws one card's content (no wrapper, no move control: the board adds those). */
		card: Snippet<[T]>;
		/** May this card go to that stage? Drives the menu and the drag targets. */
		canMove?: CanMove<T>;
		/** Saves the move. Throw (or reject) with a message in plain words to put the card back. */
		onmove: (card: T, to: string) => Promise<void> | void;
		/** Ask first: resolve false to cancel (nothing moves, nothing is saved). */
		confirm?: (card: T, to: string) => Promise<boolean> | boolean;
		/** Offer Undo in a toast after each move (only where any stage can go to any other). */
		undo?: boolean;
		/** The card's name for the menu and the announcements ("Sam"). */
		cardLabel: (card: T) => string;
		/**
		 * What the card itself already does (open it), for its context menu (DESIGN.md "Context
		 * menus"); the board adds "Move to ..." after it. Touch keeps the board's own long press.
		 */
		cardmenu?: (card: T) => CtxSpec['groups'];
		/** Spoken name of the board. */
		label: string;
		empty?: string;
		/** Shown in the first column when the whole board is empty (a compact EmptyState).
		 *  The columns are always drawn, so the flow is learnt before the first card. */
		nothingYet?: Snippet;
		/** Show only the cards this keeps (a "Mine" view); the others stay on the board, hidden. */
		filter?: (card: T) => boolean;
		/** Told the whole list as the screen shows it (moves in flight counted), for a progress meter. */
		onshown?: (cards: T[]) => void;
	} = $props();

	const uid = $props.id();
	let overrides = $state<Overrides>({});
	// New data from the server replaces whatever was in flight.
	$effect(() => {
		cards;
		overrides = {};
	});
	const shown = $derived(withOverrides(cards, overrides));
	const by = $derived(groupByStage(stages, filter ? shown.filter(filter) : shown));
	$effect(() => onshown?.(shown));

	let current = $state('');
	const currentStage = $derived(stages.some((s) => s.id === current) ? current : stages[0]?.id);
	let open = $state<Record<string, boolean>>({});
	let error = $state('');
	let said = $state('');
	let landed = $state('');
	let narrow = $state(false);

	onMount(() => {
		const mq = window.matchMedia(fit ? '(max-width: 1023.98px)' : '(max-width: 719.98px)');
		const set = () => (narrow = mq.matches);
		set();
		mq.addEventListener('change', set);
		return () => mq.removeEventListener('change', set);
	});

	const save = (c: T, to: string) =>
		runMove<T>({
			card: c,
			to,
			canMove,
			getOverrides: () => overrides,
			setOverrides: (n) => (overrides = n),
			onmove
		});

	function land(id: string) {
		landed = id;
		setTimeout(() => (landed = ''), 600);
	}

	function cardSpec(c: T): CtxSpec | null {
		const own = cardmenu?.(c) ?? [];
		const moves = targetsFor(c, stages, canMove).map((t) => ({
			label: `Move to ${t.label}`,
			onselect: () => void move(c, t.id)
		}));
		if (!moves.length && !own.length) return null;
		return { label: cardLabel(c), groups: [...own, moves] };
	}

	async function move(c: T, to: string) {
		error = '';
		if (confirm && !(await confirm(c, to))) return;
		const from = c.stage;
		// The card settles as it lands (drag, menu or keyboard alike), not when the save returns.
		land(c.id);
		const r = await save(c, to);
		if (!r.ok) {
			error = r.message;
			said = r.message;
			return;
		}
		const words = movedWords(
			cardLabel(c),
			stages.find((s) => s.id === to)
		);
		// The toast is a live region of its own, so the board's announcement stays quiet.
		if (!undo) return void (said = words);
		toast.show({
			message: words,
			tone: 'ok',
			undo: async () => {
				const now = shown.find((x) => x.id === c.id);
				if (!now || now.stage !== to)
					throw new Error(`${cardLabel(c)} has moved since, so nothing was undone.`);
				const back = await save(now, from);
				if (!back.ok) throw new Error(back.message);
				land(c.id);
				toast.show({
					message: movedWords(
						cardLabel(c),
						stages.find((s) => s.id === from)
					),
					tone: 'ok'
				});
			}
		});
	}

	// ---- Dragging (pointer events) --------------------------------------------------------
	type Drag = { id: string; x: number; y: number; w: number; dx: number; dy: number };
	let drag = $state<Drag | null>(null);
	let over = $state<string | null>(null);
	let pending: {
		c: T;
		x: number;
		y: number;
		touch: boolean;
		timer?: ReturnType<typeof setTimeout>;
		rect: DOMRect;
	} | null = null;
	let dragged: T | null = null;
	const HOLD_MS = 350;

	const targetIds = $derived(
		dragged ? targetsFor(dragged, stages, canMove).map((s) => s.id) : ([] as string[])
	);

	function begin() {
		if (!pending) return;
		const { c, x, y, rect } = pending;
		dragged = c;
		drag = { id: c.id, x, y, w: rect.width, dx: x - rect.left, dy: y - rect.top };
		window.addEventListener('touchmove', stopScroll, { passive: false });
		navigator.vibrate?.(8);
	}
	const stopScroll = (e: TouchEvent) => e.cancelable && e.preventDefault();

	function stageAt(x: number, y: number): string | null {
		const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-stage]');
		return el?.dataset.stage ?? null;
	}

	function down(e: PointerEvent, c: T) {
		if (narrow || (e.pointerType === 'mouse' && e.button !== 0)) return;
		if ((e.target as HTMLElement).closest('.bc-foot')) return;
		if (targetsFor(c, stages, canMove).length === 0) return;
		const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
		const touch = e.pointerType === 'touch';
		pending = { c, x: e.clientX, y: e.clientY, touch, rect };
		if (touch) pending.timer = setTimeout(begin, HOLD_MS);
		window.addEventListener('pointermove', onMove);
		window.addEventListener('pointerup', onUp);
		window.addEventListener('pointercancel', onCancel);
	}

	function onMove(e: PointerEvent) {
		if (!drag && pending) {
			const dist = Math.hypot(e.clientX - pending.x, e.clientY - pending.y);
			if (pending.touch) {
				if (dist > 10) cleanup(); // a scroll, not a hold
				return;
			}
			if (dist < 6) return;
			pending.x = e.clientX;
			pending.y = e.clientY;
			begin();
		}
		if (drag) {
			drag = { ...drag, x: e.clientX, y: e.clientY };
			over = stageAt(e.clientX, e.clientY);
		}
	}

	function onUp(e: PointerEvent) {
		const c = dragged;
		const to = drag ? stageAt(e.clientX, e.clientY) : null;
		const was = !!drag;
		if (was && c) carryFromGhost(c.id);
		cleanup();
		if (was) {
			// The click that ends a drag must not open the card.
			const eat = (ev: Event) => ev.stopPropagation();
			window.addEventListener('click', eat, { capture: true });
			setTimeout(() => window.removeEventListener('click', eat, { capture: true }), 0);
		}
		// Dropped back on its own column (or nowhere): it just settles home, no error.
		if (c && to && to !== c.stage) void move(c, to);
		else if (c && was) land(c.id);
	}
	const onCancel = () => {
		if (dragged && drag) carryFromGhost(dragged.id);
		cleanup();
	};

	// On drop the card in its column takes the ghost's place, then glides from there: home
	// again when nothing moved, or into its new column (the crossfade starts from where the
	// card is drawn). Transform only (`translate`); reduced motion skips it.
	let ghostEl = $state<HTMLElement>();
	function carryFromGhost(id: string) {
		if (!ghostEl || !scroller || prefersReducedMotion()) return;
		const li = scroller.querySelector<HTMLElement>(`[data-card="${CSS.escape(id)}"]`);
		if (!li) return;
		const g = ghostEl.getBoundingClientRect();
		const r = li.getBoundingClientRect();
		li.style.transition = 'none';
		li.style.translate = `${g.left - r.left}px ${g.top - r.top}px`;
		requestAnimationFrame(() =>
			requestAnimationFrame(() => {
				li.style.transition = '';
				li.style.translate = '';
			})
		);
	}

	function cleanup() {
		if (pending?.timer) clearTimeout(pending.timer);
		pending = null;
		dragged = null;
		drag = null;
		over = null;
		window.removeEventListener('pointermove', onMove);
		window.removeEventListener('pointerup', onUp);
		window.removeEventListener('pointercancel', onCancel);
		window.removeEventListener('touchmove', stopScroll);
	}

	function onKey(e: KeyboardEvent) {
		if (e.key === 'Escape' && drag) cleanup();
	}

	const ghost = $derived(drag ? (shown.find((c) => c.id === drag!.id) ?? null) : null);
	const counts = (id: string) => by[id]?.length ?? 0;
	const strip = $derived(stages.map((s) => ({ value: s.id, label: `${s.label} ${counts(s.id)}` })));
	// Five columns fit from about 1280px (a folded stage is narrower); below that the board
	// scrolls sideways inside itself, the edge with more behind it fades, and the scroll box is
	// a tab stop so arrow keys can scroll it.
	const cols = $derived(
		stages
			.map((s) => {
				const folded = s.collapsed && !open[s.id] && !narrow;
				if (fit) return folded ? 'var(--sb-rail)' : 'minmax(var(--sb-col), 1fr)';
				return folded ? 'minmax(200px, 0.85fr)' : 'minmax(216px, 1fr)';
			})
			.join(' ')
	);
	const [send, receive] = cardCrossfade();
	let scroller = $state<HTMLElement>();
	let more = $state({ left: false, right: false });
	function edges() {
		if (!scroller || narrow) return void (more = { left: false, right: false });
		const max = scroller.scrollWidth - scroller.clientWidth;
		more = { left: scroller.scrollLeft > 2, right: scroller.scrollLeft < max - 2 };
	}
	$effect(() => {
		void cols;
		void narrow;
		edges();
		if (!scroller || typeof ResizeObserver === 'undefined') return;
		const ro = new ResizeObserver(edges);
		ro.observe(scroller);
		return () => ro.disconnect();
	});
</script>

<svelte:window onkeydown={onKey} />

<div class="sb" class:fit class:dragging={!!drag} data-tour={tour}>
	<p class="visually-hidden" role="status" aria-live="polite">{said}</p>
	{#if error}
		<p class="err" role="alert">{error}</p>
	{/if}

	<div class="strip">
		<Segmented
			name="stage-{uid}"
			legend="Show one stage of {label}"
			options={strip}
			value={currentStage}
			onchange={(v) => (current = v)}
		/>
	</div>

	<!-- svelte-ignore a11y_no_noninteractive_tabindex (a scroll box must be keyboard reachable) -->
	<div
		class="board"
		class:more-left={more.left}
		class:more-right={more.right}
		role="group"
		aria-label={label}
		style:grid-template-columns={cols}
		bind:this={scroller}
		onscroll={edges}
		tabindex={more.left || more.right ? 0 : undefined}
	>
		{#each stages as s (s.id)}
			{@const list = by[s.id] ?? []}
			{@const folded = !!s.collapsed && !open[s.id] && !narrow}
			<section
				class="col"
				class:cur={s.id === currentStage}
				class:over={!!drag && over === s.id && targetIds.includes(s.id)}
				class:nodrop={!!drag && !targetIds.includes(s.id)}
				class:rail={fit && folded}
				data-stage={s.id}
				aria-labelledby="{uid}-{s.id}"
			>
				{#if fit && folded}
					<!-- A folded stage on a page-wide board: a slim rail, one button, still a drop target. -->
					<button
						type="button"
						class="railbtn"
						aria-expanded="false"
						onclick={() => (open[s.id] = true)}
					>
						<IconTile sem={s.sem ?? 'stage-closed'} size="sm" />
						<span class="count">{list.length}</span>
						<span class="raillabel" id="{uid}-{s.id}">
							{s.label}<span class="visually-hidden">, show</span>
						</span>
					</button>
				{:else}
					<header class="head tinted" data-hue={lookup(s.sem ?? 'stage-closed').hue}>
						<IconTile sem={s.sem ?? 'stage-closed'} size="sm" />
						<h3 id="{uid}-{s.id}">{s.label}</h3>
						<span class="count" aria-label="{list.length} {list.length === 1 ? 'card' : 'cards'}">
							{list.length}
						</span>
					</header>
					{#if s.collapsed && !narrow}
						<button
							type="button"
							class="fold"
							aria-expanded={!folded}
							onclick={() => (open[s.id] = !open[s.id])}
						>
							{folded ? 'Show' : 'Hide'}<span class="visually-hidden"> {s.label}</span>
						</button>
					{/if}
					{#if s.hint}<p class="hint">{s.hint}</p>{/if}
					{#if !folded}
						<ul class="cards">
							{#each list as c (c.id)}
								{@const targets = targetsFor(c, stages, canMove)}
								<li
									class="bc"
									in:receive={{ key: c.id }}
									out:send={{ key: c.id }}
									animate:listFlip
									class:lifted={drag?.id === c.id}
									class:landed={landed === c.id}
									data-card={c.id}
									onpointerdown={(e) => down(e, c)}
									oncontextmenu={(e) => pending?.touch && e.preventDefault()}
									use:contextMenu={{ items: () => cardSpec(c), links: true, touch: false }}
								>
									<div class="bc-body">{@render card(c)}</div>
									{#if targets.length}
										<div class="bc-foot">
											<Menu
												icon="more"
												label="Move {cardLabel(c)} to another stage"
												items={targets.map((t) => ({
													label: `Move to ${t.label}`,
													onselect: () => void move(c, t.id)
												}))}
											/>
										</div>
									{/if}
								</li>
							{:else}
								{#if nothingYet && !drag && !cards.length && s.id === stages[0]?.id}
									<li class="first">{@render nothingYet()}</li>
								{:else}
									<li class="none">{drag && targetIds.includes(s.id) ? 'Drop here' : empty}</li>
								{/if}
							{/each}
						</ul>
					{:else if drag && targetIds.includes(s.id)}
						<p class="none">Drop here</p>
					{/if}
				{/if}
			</section>
		{/each}
	</div>

	{#if drag && ghost}
		<div
			bind:this={ghostEl}
			class="ghost"
			aria-hidden="true"
			style:left="{drag.x - drag.dx}px"
			style:top="{drag.y - drag.dy}px"
			style:width="{drag.w}px"
		>
			<div class="bc-body">{@render card(ghost)}</div>
		</div>
	{/if}
</div>

<style>
	.head.tinted {
		border-radius: var(--r-sm);
		background: var(--huebg);
		box-shadow: inset 0 -2px 0 color-mix(in srgb, var(--hue) 55%, transparent); /* raw-ok: stripe in a mixed colour */
		padding: var(--s-1) var(--s-2);
		min-height: 2.75rem;
	}
	/* Icon, name and count stay on one line in every column; only a Show button may drop. */
	.head.tinted h3 {
		flex: 1 1 0;
		font-size: var(--t-sm);
		line-height: var(--lh-head);
		white-space: nowrap;
	}
	.col > .fold {
		align-self: flex-start;
	}
	@media (max-width: 719.98px) and (prefers-reduced-motion: no-preference) {
		.col.cur {
			animation: stage-in var(--dur-move) var(--ease-out);
		}
	}
	@keyframes stage-in {
		from {
			opacity: 0;
			transform: translateY(6px);
		}
	}
	.sb {
		min-width: 0;
	}
	.err {
		margin: 0 0 var(--s-3);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--badbg);
		color: var(--badink);
		font-weight: var(--w-semi);
	}
	.strip {
		display: none;
		margin-bottom: var(--s-3);
	}
	.board {
		/* Holds absolutely placed bits (visually hidden words) inside the scroll box, so a
		   wide board scrolls itself and never widens the page. */
		position: relative;
		display: grid;
		gap: var(--gutter);
		/* Columns share the row's height. */
		align-items: stretch;
		overflow-x: auto;
		padding-bottom: var(--s-3);
		scrollbar-color: var(--ln2) var(--sf2);
		scrollbar-width: auto;
	}
	/* The edge with more columns behind it fades: a visible hint that the board scrolls. */
	.board.more-right {
		mask-image: linear-gradient(to right, #000 calc(100% - 48px), transparent);
	}
	.board.more-left {
		mask-image: linear-gradient(to left, #000 calc(100% - 48px), transparent);
	}
	.board.more-left.more-right {
		mask-image: linear-gradient(
			to right,
			transparent,
			#000 48px,
			#000 calc(100% - 48px),
			transparent
		);
	}
	.col {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		padding: var(--s-3);
		border-radius: var(--r-lg);
		background: var(--sf2);
		box-shadow: var(--ring);
		transition:
			background-color var(--dur-2) var(--ease-out),
			box-shadow var(--dur-2) var(--ease-out),
			opacity var(--dur-2) var(--ease-out);
	}
	.col.over {
		background: var(--accbg);
		box-shadow: var(--ring-acc);
	}
	.col.nodrop {
		opacity: 0.45;
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		flex-wrap: wrap;
		min-height: 32px;
	}
	.head h3 {
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-bold);
		color: var(--ink);
	}
	.count {
		min-width: 24px;
		padding: 0 var(--s-2);
		border-radius: var(--r-pill);
		background: var(--sf);
		box-shadow: var(--ring-firm);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		text-align: center;
	}
	.fold {
		margin-left: auto;
		min-height: 44px;
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--acc);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		cursor: pointer;
	}
	.fold:hover {
		background: var(--sf);
	}
	.fold:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 1px;
	}
	.hint {
		margin: 0;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.cards {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
		min-height: 56px;
	}
	.bc {
		position: relative;
		display: flex;
		align-items: flex-start;
		gap: var(--s-1);
		padding: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: var(--e-1);
		cursor: grab;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
		transition:
			box-shadow var(--dur-2) var(--ease-out),
			transform var(--dur-2) var(--ease-out),
			translate var(--dur-3) var(--ease-spring),
			opacity var(--dur-1) var(--ease-out);
	}
	@media (hover: hover) {
		.bc:hover {
			box-shadow: var(--e-2);
		}
	}
	.bc.lifted {
		opacity: 0.35;
	}
	/* The settle (DESIGN.md "Dragged cards lift"): a card that has just moved arrives a touch
	   big and tilted, dips past flat and comes to rest. `scale` and `rotate` (not `transform`)
	   so it runs alongside the crossfade that carries the card across. */
	.bc.landed {
		animation: settle var(--dur-3) var(--ease-out);
	}
	@keyframes settle {
		0% {
			scale: 1.03;
			rotate: 1.5deg;
		}
		55% {
			scale: 0.99;
			rotate: -0.4deg;
		}
		100% {
			scale: 1;
			rotate: 0deg;
		}
	}
	.bc-body {
		flex: 1;
		min-width: 0;
	}
	.bc-foot {
		flex-shrink: 0;
		margin: calc(var(--s-1) * -1) calc(var(--s-1) * -1) 0 0;
	}
	.first {
		list-style: none;
		padding: 0 var(--s-1);
	}
	.none {
		margin: 0;
		padding: var(--s-4) var(--s-2);
		border-radius: var(--r-sm);
		border: 1px dashed var(--ln2);
		color: var(--ink3);
		font-size: var(--t-sm);
		text-align: center;
		list-style: none;
	}
	.ghost {
		position: fixed;
		z-index: var(--z-drag);
		display: flex;
		padding: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: var(--e-1);
		pointer-events: none;
		/* Picked up: it tilts a little, grows a touch and rises to --e-3 on a small spring. The
		   shadow is a layer that fades in, so only opacity and transform animate. */
		rotate: 1.5deg;
		scale: 1.03;
		animation: pick-up var(--dur-2) var(--ease-spring) both;
	}
	.ghost::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		box-shadow: var(--e-3);
		pointer-events: none;
		animation: pick-up-shadow var(--dur-2) var(--ease-out) both;
	}
	@keyframes pick-up {
		from {
			rotate: 0deg;
			scale: 1;
		}
	}
	@keyframes pick-up-shadow {
		from {
			opacity: 0;
		}
	}
	.dragging {
		cursor: grabbing;
	}

	/* `fit`: the board is the page. Columns share the width (they only scroll when even the
	   narrowest column cannot fit), sit a little tighter, and run to the foot of the panel when
	   the page gives the board the height. */
	.sb.fit {
		--sb-col: 9.5rem;
		--sb-rail: 3.5rem;
		display: flex;
		flex-direction: column;
		flex: 1 1 auto;
	}
	.sb.fit .board {
		flex: 1 1 auto;
		gap: var(--s-3);
	}
	.sb.fit .col {
		padding: var(--s-2);
	}
	/* Narrow lanes: the head keeps name and count on one line (the tile waits for 1280px), and
	   the card's Move menu sits in its bottom corner so the title has the card's full width.
	   The card's last line leaves room for it. */
	.sb.fit .head {
		flex-wrap: nowrap;
	}
	.sb.fit .head h3 {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.sb.fit .head :global(.tile) {
		display: none;
	}
	.sb.fit .bc {
		padding: var(--s-2) var(--s-3);
	}
	.sb.fit .bc-foot {
		position: absolute;
		inset-inline-end: var(--s-1);
		bottom: var(--s-1);
		margin: 0;
	}
	.col.rail {
		padding: var(--s-1);
	}
	.railbtn {
		flex: 1 1 auto;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--s-2);
		min-width: 44px;
		padding: var(--s-2) 0;
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		cursor: pointer;
	}
	.railbtn:hover {
		background: var(--sf);
	}
	.railbtn:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 1px;
	}
	.raillabel {
		writing-mode: vertical-rl;
		white-space: nowrap;
	}
	@media (min-width: 1280px) {
		.sb.fit {
			--sb-col: 11rem;
		}
		.sb.fit .board {
			gap: var(--gutter);
		}
		.sb.fit .col {
			padding: var(--s-3);
		}
		.sb.fit .head :global(.tile) {
			display: grid;
		}
		.sb.fit .bc {
			padding: var(--s-3);
		}
	}
	/* A `fit` board shows one stage at a time up to 1024px (the rules of the phone block below). */
	@media (max-width: 1023.98px) {
		.sb.fit .strip {
			display: block;
			overflow-x: auto;
			scrollbar-width: none;
		}
		.sb.fit .strip::-webkit-scrollbar {
			display: none;
		}
		.sb.fit .strip :global(.seg) {
			flex-wrap: nowrap;
			width: max-content;
		}
		.sb.fit .strip :global(.opt span) {
			padding: 0 var(--s-3);
			white-space: nowrap;
		}
		/* Large text: the stages take a second row and none is cut. */
		:global(:root[data-text='large']) .sb.fit .strip :global(.seg) {
			flex-wrap: wrap;
			width: auto;
		}
		.sb.fit .board {
			display: block;
			overflow: visible;
		}
		.sb.fit .col:not(.cur) {
			display: none;
		}
		.sb.fit .col {
			background: transparent;
			box-shadow: none;
			padding: 0;
		}
		.sb.fit .head {
			display: none;
		}
		.sb.fit .bc {
			cursor: default;
			padding: var(--s-3);
		}
	}
	/* Two cards across on a tablet: the one stage on screen uses the width. */
	@media (min-width: 720px) and (max-width: 1023.98px) {
		.sb.fit .cards {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			align-items: start;
		}
		.sb.fit .cards > .first,
		.sb.fit .cards > .none {
			grid-column: 1 / -1;
		}
	}

	@media (max-width: 719.98px) {
		.strip {
			display: block;
			/* One row that scrolls, never three wrapped rows of chips above the cards. */
			overflow-x: auto;
			scrollbar-width: none;
		}
		.strip::-webkit-scrollbar {
			display: none;
		}
		.strip :global(.seg) {
			flex-wrap: nowrap;
			width: max-content;
		}
		.strip :global(.opt span) {
			padding: 0 var(--s-3);
			white-space: nowrap;
		}
		.board {
			display: block;
			overflow: visible;
		}
		.col:not(.cur) {
			display: none;
		}
		.col {
			background: transparent;
			box-shadow: none;
			padding: 0;
		}
		.head {
			display: none;
		}
		.bc {
			cursor: default;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.bc.landed {
			animation: none;
		}
		.ghost,
		.ghost::after {
			rotate: none;
			scale: none;
			animation: none;
		}
		.col,
		.bc {
			transition: none;
		}
	}
</style>
