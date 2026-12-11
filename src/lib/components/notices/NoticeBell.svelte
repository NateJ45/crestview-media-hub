<script lang="ts">
	// The rail's bell. From 1024px a popover under the bell, below it the shared bottom Sheet.
	// Both are modal dialogs, so focus stays inside and Escape closes; arrow keys, Home and End
	// move between rows. What needs an answer comes first. The link underneath is the full
	// inbox, and without scripts the bell is simply that link. docs/DESIGN.md "Notifications".
	import { onMount, tick } from 'svelte';
	import { fade } from 'svelte/transition';
	import { afterNavigate, invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import { Button, EmptyState, IconButton, Sheet } from '../ui/index.js';
	import NoticeRow from './NoticeRow.svelte';
	import { postQuietly } from './send.js';
	import { NETWORK_WORDS, ROLLBACK_WORDS } from '#lib/forms/enhance.js';
	import { toast } from '#lib/toast.svelte.js';
	import { listFlip, rise } from '#lib/motion.js';
	import { whenQuiet } from '#lib/quiet.js';
	import { byPriority, noticeLink, sortForBell, type NoticeItem } from '#lib/notices.js';
	import { viewTeam } from '#lib/team-focus.js';
	import { badgeCount, bellLabel } from '#lib/top-rail.js';

	let {
		count: stored,
		items: given,
		current = false,
		pending = false
	}: {
		count: number;
		items: NoticeItem[];
		current?: boolean;
		/** The list is still on its way (the frame streams it): no number, "Checking" inside. */
		pending?: boolean;
	} = $props();

	let open = $state(false);
	let wide = $state(false);
	let dialog = $state<HTMLDialogElement>();
	let anchor = $state<HTMLElement>();
	let pos = $state({ top: 56, right: 12 });
	let marking = $state(false);
	// "Mark all read" shows at once (DESIGN.md "Saves that show at once"): the rows lose their
	// New and the badge drops the unread heads-ups before the hub answers; a refusal puts them back.
	let allRead = $state(false);
	const items = $derived(
		allRead ? given.map((i) => (i.unread ? { ...i, unread: false } : i)) : given
	);
	const count = $derived(
		allRead
			? Math.max(0, stored - given.filter((i) => i.priority === 'heads' && i.unread).length)
			: stored
	);
	const groups = $derived(byPriority(sortForBell(items, viewTeam(page.data, page.url.pathname))));

	// The count is re-read when the window comes back and after moving around, at most every
	// 15 seconds; a rota change already reloads it through the live connection.
	// Re-reading it re-runs the whole frame's load (rail, faces, tours...), so after moving between
	// pages it waits longer (a minute) and for an idle moment, so it never slows the next click
	// (docs/PERFORMANCE.md "Moving between pages").
	// And it never starts on top of a press (`whenQuiet`, "The frame answers the press"): a press
	// that lands while the frame is re-reading loads the frame and the page in one slow request.
	// So coming back to the window, the commonest moment to tap something, waits for two still
	// seconds first, and a press or a page on its way puts it off.
	let last = 0;
	let waiting: (() => void) | null = null;
	function refresh(gap = 15_000) {
		if (Date.now() - last < gap) return;
		last = Date.now();
		void invalidate('hub:notices');
	}
	function refreshSoon(gap: number, quiet: number) {
		if (Date.now() - last < gap) return;
		waiting?.();
		waiting = whenQuiet(() => refresh(gap), quiet);
	}
	const NAV_GAP = 60_000;
	onMount(() => {
		last = Date.now();
		const back = () => document.visibilityState === 'visible' && refreshSoon(15_000, 2000);
		addEventListener('focus', back);
		document.addEventListener('visibilitychange', back);
		return () => {
			waiting?.();
			removeEventListener('focus', back);
			document.removeEventListener('visibilitychange', back);
		};
	});
	afterNavigate((nav) => {
		open = false;
		if (nav.type !== 'enter') refreshSoon(NAV_GAP, 4000);
	});

	$effect(() => {
		if (!dialog) return;
		if (open && wide && !dialog.open) dialog.showModal();
		if ((!open || !wide) && dialog.open) dialog.close();
	});

	async function show(e: MouseEvent) {
		if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
		e.preventDefault();
		wide = matchMedia('(min-width: 1024px)').matches;
		const r = anchor?.getBoundingClientRect();
		if (r) pos = { top: r.bottom + 8, right: Math.max(8, innerWidth - r.right - 8) };
		open = true;
		await tick();
		// Start on the first row, not the Close button.
		requestAnimationFrame(() =>
			document.querySelector<HTMLElement>('dialog[open] [data-row-link]')?.focus()
		);
		invalidate('hub:notices');
	}

	// Arrows, Home and End move between rows from anywhere in the panel (the Close button
	// included); Tab goes round inside it.
	function keys(e: KeyboardEvent) {
		const box = e.currentTarget as HTMLElement;
		if (e.key === 'Tab' && box.classList.contains('in')) {
			const all = [...box.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')].filter(
				(x) => x.offsetParent !== null
			);
			const edge = e.shiftKey ? all[0] : all.at(-1);
			if (document.activeElement === edge) {
				e.preventDefault();
				(e.shiftKey ? all.at(-1) : all[0])?.focus();
			}
			return;
		}
		if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
		const rows = [...box.querySelectorAll<HTMLElement>('[data-row-link]')];
		if (!rows.length) return;
		e.preventDefault();
		const at = rows.findIndex((r) => r.parentElement?.contains(document.activeElement));
		const to =
			e.key === 'Home'
				? 0
				: e.key === 'End'
					? rows.length - 1
					: e.key === 'ArrowDown'
						? (at + 1) % rows.length
						: (at <= 0 ? rows.length : at) - 1;
		rows[to].focus();
	}

	async function readAll() {
		marking = true;
		allRead = true;
		try {
			const r = await postQuietly('/my/for-you?/readAll', {});
			if (r.type !== 'success') throw new Error(ROLLBACK_WORDS);
			await invalidate('hub:notices');
		} catch (e) {
			toast.show({
				message: e instanceof TypeError ? NETWORK_WORDS : ROLLBACK_WORDS,
				tone: 'error'
			});
		} finally {
			allRead = false;
			marking = false;
		}
	}
</script>

{#snippet list()}
	<div class="list">
		{#if pending && !items.length}
			<div class="none" in:fade={{ duration: 150 }}>
				<EmptyState title="Checking" icon="clock" compact>
					Your cover asks, changes and news are on their way.
				</EmptyState>
			</div>
		{:else if !items.length}
			<div class="none" in:fade={{ duration: 150 }}>
				<EmptyState title="You're all caught up" icon="check" compact>
					Cover asks, changes to your Sundays, news and meetings land here.
				</EmptyState>
			</div>
		{/if}
		{#each groups as g (g.priority)}
			<section aria-label={g.label}>
				<h3>{g.label} <span class="n">{g.items.length}</span></h3>
				<ul>
					{#each g.items as item (item.key)}
						<li animate:listFlip in:rise out:fade={{ duration: 120 }}>
							<NoticeRow {item} grouped href={noticeLink(item.key)} />
						</li>
					{/each}
				</ul>
			</section>
		{/each}
	</div>
{/snippet}

{#snippet foot()}
	<div class="foot">
		<Button href="/my/for-you" variant="secondary" iconEnd="chevron">Open the inbox</Button>
		{#if items.some((i) => i.unread)}
			<Button variant="quiet" busy={marking} onclick={readAll}>Mark all read</Button>
		{/if}
	</div>
{/snippet}

<span class="bellwrap" bind:this={anchor}>
	<IconButton
		icon="bell"
		label={bellLabel(count)}
		href="/my/for-you"
		aria-haspopup="dialog"
		aria-expanded={open}
		aria-current={current ? 'page' : undefined}
		onclick={show as never}
	/>
	{#key count}
		{#if count > 0}
			<span class="badge" aria-hidden="true" in:rise={{ y: 6 }}>{badgeCount(count)}</span>
		{/if}
	{/key}
</span>

{#if wide}
	<dialog
		bind:this={dialog}
		class="pop"
		aria-label="Notifications"
		style:top="{pos.top}px"
		style:right="{pos.right}px"
		onclose={() => (open = false)}
		onclick={(e) => e.target === dialog && (open = false)}
	>
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="in" onkeydown={keys}>
			<header>
				<h2>For you</h2>
				<IconButton icon="close" label="Close" onclick={() => (open = false)} />
			</header>
			{@render list()}
			{@render foot()}
		</div>
	</dialog>
{:else}
	<Sheet bind:open title="For you" footer={foot}>
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="bleed" onkeydown={keys}>{@render list()}</div>
	</Sheet>
{/if}

<style>
	.bellwrap {
		position: relative;
		display: inline-flex;
	}
	/* White on the navy phone header; the button colours on the light rail from 1024px. */
	.badge {
		position: absolute;
		top: var(--s-h);
		right: 0;
		min-width: 18px;
		height: 18px;
		padding: 0 var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--white);
		color: var(--chrome);
		box-shadow: 0 0 0 var(--ring-w-2) var(--chrome);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		line-height: 18px; /* raw-ok: one line centred in the 18px badge */
		text-align: center;
		font-variant-numeric: tabular-nums;
		pointer-events: none;
	}
	@media (min-width: 1024px) {
		.badge {
			background: var(--btn);
			color: var(--btnink);
			box-shadow: 0 0 0 var(--ring-w-2) var(--bg);
		}
	}
	.pop {
		position: fixed;
		margin: 0;
		inset: auto;
		width: min(34rem, calc(100vw - 24px));
		max-height: min(40rem, calc(100dvh - 80px));
		padding: 0;
		border: 0;
		border-radius: var(--r-lg);
		background: var(--sf);
		color: var(--ink);
		box-shadow: var(--e-3);
		opacity: 1;
		transform: none;
		transition:
			opacity var(--dur-2) var(--ease-out),
			transform var(--dur-2) var(--ease-out),
			display var(--dur-2) allow-discrete,
			overlay var(--dur-2) allow-discrete;
	}
	.pop:not([open]) {
		opacity: 0;
		transform: translateY(-6px);
	}
	@starting-style {
		.pop[open] {
			opacity: 0;
			transform: translateY(-6px);
		}
	}
	.pop::backdrop {
		background: transparent;
	}
	.in {
		display: flex;
		flex-direction: column;
		max-height: min(40rem, calc(100dvh - 80px));
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: var(--s-2) var(--s-3) var(--s-2) var(--s-4);
		border-bottom: 1px solid var(--ln);
	}
	h2 {
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
	}
	.list {
		overflow-y: auto;
		min-height: 0;
	}
	/* The compact empty state has no side padding of its own: give it the header's inset,
	   and set its line under the title rather than under the ring. */
	.none {
		padding: var(--s-2) var(--s-4);
	}
	.none :global(.body) {
		grid-column: 2;
	}
	/* The Sheet pads its body: rows run to its edges. */
	.bleed {
		margin: 0 calc(-1 * var(--s-5));
	}
	h3 {
		display: flex;
		gap: var(--s-2);
		padding: var(--s-2) var(--s-4);
		background: var(--sf2);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	.n {
		color: var(--ink3);
		font-weight: var(--w-semi);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li + li {
		border-top: 1px solid var(--ln);
	}
	.foot {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--s-2);
		width: 100%;
	}
	.pop .foot {
		padding: var(--s-3) var(--s-4);
		border-top: 1px solid var(--ln);
	}
	@media (prefers-reduced-motion: reduce) {
		.pop:not([open]) {
			transform: none;
		}
	}
</style>
