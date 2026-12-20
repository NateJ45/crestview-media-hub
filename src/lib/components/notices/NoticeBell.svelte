<script lang="ts" module>
	// When the list was last re-read. Shared: the frame holds two bells (the rail's and the phone
	// header's, one of them not drawn), and they must not both ask.
	let last = 0;
</script>

<script lang="ts">
	// The bell: on the right rail from 1024px (`numbered`: its count shows) and in the phone's
	// header (a dot). It opens the shared Sheet: a side panel from 1024px, the whole screen below
	// it. A modal dialog, so focus stays inside and Escape closes; arrow keys, Home and End
	// move between rows. What needs an answer comes first. The link underneath is the full
	// inbox, and without scripts the bell is simply that link. docs/DESIGN.md "Notifications".
	import { onMount, tick } from 'svelte';
	import { fade } from 'svelte/transition';
	import { afterNavigate, invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import { Button, EmptyState, IconButton, Sheet } from '../ui/index.js';
	import NoticeRow from './NoticeRow.svelte';
	import { postQuietly } from './send.js';
	import { reloadPage } from '#lib/reload.js';
	import { lostWords, ROLLBACK_WORDS } from '#lib/forms/enhance.js';
	import { toast } from '#lib/toast.svelte.js';
	import { listFlip, rise } from '#lib/motion.js';
	import { whenQuiet } from '#lib/quiet.js';
	import { byPriority, noticeLink, sortForBell, type NoticeItem } from '#lib/notices.js';
	import { viewTeam } from '#lib/team-focus.js';
	import { badgeCount, bellLabel } from '#lib/top-rail.js';
	import { framePanels } from '#lib/frame-panels.svelte.js';

	let {
		count: stored,
		items: given,
		current = false,
		pending = false,
		numbered = false
	}: {
		count: number;
		items: NoticeItem[];
		current?: boolean;
		/** The list is still on its way (the frame streams it): no number, "Checking" inside. */
		pending?: boolean;
		/** The count as a number, not a dot (the right rail). */
		numbered?: boolean;
	} = $props();

	let open = $state(false);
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

	async function show(e: MouseEvent) {
		if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
		e.preventDefault();
		framePanels.open = null;
		open = true;
		await tick();
		// Start on the first row, not the Close button.
		requestAnimationFrame(() =>
			document.querySelector<HTMLElement>('dialog[open] [data-row-link]')?.focus()
		);
		invalidate('hub:notices');
	}

	// Arrows, Home and End move between rows.
	function keys(e: KeyboardEvent) {
		const box = e.currentTarget as HTMLElement;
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
			await reloadPage(() => invalidate('hub:notices'));
		} catch (e) {
			toast.show({
				message: e instanceof Error && e.message === ROLLBACK_WORDS ? ROLLBACK_WORDS : lostWords(e),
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
			<Button variant="quiet" busy={marking} onclick={readAll}>
				Mark {items.filter((i) => i.unread).length} read
			</Button>
		{/if}
	</div>
{/snippet}

<span class="bellwrap">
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
			<span class="badge" class:numbered aria-hidden="true" in:rise={{ y: 6 }}>
				{numbered ? badgeCount(count) : ''}
			</span>
		{/if}
	{/key}
</span>

<Sheet bind:open title="For you" footer={foot} side="right" size="full" veil="light">
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="bleed" onkeydown={keys}>{@render list()}</div>
</Sheet>

<style>
	.bellwrap {
		position: relative;
		display: inline-flex;
	}
	/* On a phone alerts are a dot, not a number; the button's name says how many. */
	.badge {
		position: absolute;
		top: var(--s-2);
		right: var(--s-2);
		width: 10px;
		height: 10px;
		border-radius: var(--r-pill);
		background: var(--btn);
		box-shadow: 0 0 0 var(--ring-w-2) var(--page);
		pointer-events: none;
	}
	.badge.numbered {
		top: calc(-1 * var(--s-h));
		right: calc(-1 * var(--s-1));
		width: auto;
		min-width: var(--s-5);
		height: var(--s-5);
		padding: 0 var(--s-1);
		background: var(--brand-band-ink);
		box-shadow: 0 0 0 var(--ring-w-2) var(--brand-band);
		color: var(--brand-band);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		line-height: var(--s-5);
		text-align: center;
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
</style>
