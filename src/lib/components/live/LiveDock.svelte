<script lang="ts">
	// The strip at the bottom of a live view, in reach of a thumb. The caller: one big Standby /
	// Go button (two taps unless "One-tap Go"; on the last item it says "End service" and always
	// opens End's confirm first, one-tap or not), then Back
	// and Something's wrong beneath it. End lives up in the Now panel (LiveEnd), never beside Back.
	// Space or Enter presses the big button. A follower: Back to now (when browsing) on a row of
	// its own, then Big cue (a phone, when they have a cue) beside Something's wrong, as two equal
	// buttons. Every control is 56px on a phone. docs/DESIGN.md "Live Sunday".
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import Icon from '../Icon.svelte';
	import Button from '../ui/Button.svelte';
	import LiveEnd from './LiveEnd.svelte';
	import LiveHelp from './LiveHelp.svelte';
	import { bigCue } from './big-cue.svelte.js';
	import { endsService, primaryAction, primaryWords, runItems } from '#lib/live-run.js';
	import type { LiveRunClient } from '#lib/live-run-client.svelte.js';

	let {
		lr,
		picked = null,
		onpicked,
		browsing = false,
		onnow,
		peek = ''
	}: {
		lr: LiveRunClient;
		/** The tile the caller tapped: the next Standby goes there. */
		picked?: number | null;
		/** The pick has been used. */
		onpicked?: () => void;
		/** A follower looking at another item. */
		browsing?: boolean;
		onnow?: () => void;
		/** What a browsing follower is looking at. */
		peek?: string;
	} = $props();

	const run = $derived(lr.state.run!);
	const items = $derived(runItems(run.order));
	const action = $derived(
		primaryAction({
			current: run.current,
			standby: run.standby,
			picked,
			count: items.length,
			single: lr.single
		})
	);
	const ending = $derived(endsService(action, items.length));
	// The Go that ends the service waits behind the same confirm as "End service".
	let confirmEnd = $state(false);
	const words = $derived(
		primaryWords(
			action,
			items.map((i) => i.title)
		)
	);
	// A worship-team follower has nothing to press: no empty strip for them.
	const useful = $derived(
		run.youAreCaller ||
			browsing ||
			lr.offline ||
			run.callerAway ||
			!!lr.message ||
			lr.state.canCall ||
			(!!page.data.myRoles &&
				(can(page.data.myRoles, 'gear.read') || can(page.data.myRoles, 'team.enter')))
	);
	let tabsH = $state(0);

	async function primary() {
		const from = run.current;
		const { kind, target } = action;
		if (endsService(action, items.length)) {
			confirmEnd = true;
			return;
		}
		const done =
			kind === 'standby'
				? await lr.call('standby', { from, target })
				: await lr.call('go', { from, to: target });
		if (done) onpicked?.();
	}

	/** The confirmed last Go: still the guarded write that names the item it is leaving. */
	async function goEnd() {
		const done = await lr.call('go', { from: run.current, to: items.length });
		if (done) onpicked?.();
		return !!done;
	}

	/** Space or Enter from the page or a cue tile; any other control keeps its own keys. */
	const wants = (t: EventTarget | null) =>
		t instanceof HTMLElement &&
		(t === document.body || t.hasAttribute('data-i') || t.tagName === 'MAIN');

	function onKey(e: KeyboardEvent) {
		if (!run.youAreCaller || (e.key !== ' ' && e.key !== 'Enter')) return;
		if (e.ctrlKey || e.metaKey || e.altKey || !wants(e.target)) return;
		if (document.querySelector('dialog[open]')) return;
		// Both the down and the up: a focused tile must not also be "clicked" by the same key.
		e.preventDefault();
		if (e.type === 'keydown' && !e.repeat) void primary();
	}

	let dockEl = $state<HTMLElement>();

	onMount(() => {
		// Toasts and moments sit above the strip, never over it (--strip-clear, app.css).
		const root = document.documentElement;
		const ro = new ResizeObserver(() => {
			const h = dockEl && !dockEl.hidden ? dockEl.offsetHeight : 0;
			root.style.setProperty('--strip-clear', h ? `${h + 12}px` : '0px');
		});
		if (dockEl) ro.observe(dockEl);
		const measure = () => {
			const t = document.querySelector<HTMLElement>('.tabs');
			tabsH = t && getComputedStyle(t).display !== 'none' ? t.offsetHeight : 0;
		};
		measure();
		addEventListener('resize', measure);
		addEventListener('keydown', onKey, true);
		addEventListener('keyup', onKey, true);
		return () => {
			ro.disconnect();
			root.style.removeProperty('--strip-clear');
			removeEventListener('resize', measure);
			removeEventListener('keydown', onKey, true);
			removeEventListener('keyup', onKey, true);
		};
	});
</script>

<div
	class="dock num-mono"
	data-no-ctx
	data-strip
	bind:this={dockEl}
	class:caller={run.youAreCaller}
	hidden={!useful}
	style:--tabs-h="{tabsH}px"
>
	{#if lr.message}<p class="msg" role="alert">{lr.message}</p>{/if}
	{#if lr.offline || run.callerAway}
		<p class="msg" role="status">
			<Icon name="alert" size={16} stroke={2.4} />
			{lr.offline ? 'Reconnecting' : 'Caller reconnecting'}
		</p>
	{/if}
	{#if peek}<p class="peek">{peek}</p>{/if}
	{#if run.youAreCaller}
		<div class="back">
			<Button
				variant="secondary"
				size="lg"
				full
				icon="arrow-left"
				disabled={run.current === 0 || lr.busy}
				onclick={() => lr.call('back', { from: run.current })}
			>
				Back
			</Button>
		</div>
		<button
			type="button"
			class="go sweep is-{action.kind}"
			disabled={lr.busy}
			aria-keyshortcuts="Space Enter"
			onclick={primary}
		>
			<span class="verb">
				<Icon
					name={action.kind === 'standby' ? 'hand' : ending ? 'check' : 'play'}
					size={22}
					stroke={2.4}
				/>{words.verb}
			</span>
			<span class="what">{words.what}</span>
		</button>
		<div class="help"><LiveHelp {lr} /></div>
		<LiveEnd {lr} bind:open={confirmEnd} button={false} confirm={goEnd} />
	{:else}
		{#if browsing}
			<div class="now">
				<Button size="lg" full icon="play" onclick={() => onnow?.()}>Back to now</Button>
			</div>
		{/if}
		{#if bigCue.can}
			<div class="bigc">
				<Button
					variant="secondary"
					size="lg"
					full
					icon="megaphone"
					onclick={() => (bigCue.ask = true)}
				>
					Big cue
				</Button>
			</div>
		{/if}
		<div class="help"><LiveHelp {lr} /></div>
	{/if}
</div>

<style>
	.dock {
		position: sticky;
		z-index: var(--z-dock);
		bottom: calc(var(--tabs-h) + env(safe-area-inset-bottom) + var(--s-2));
		display: flex;
		flex-wrap: wrap;
		align-items: stretch;
		gap: var(--s-2);
		padding: var(--s-2);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-3);
		/* 56px controls: a thumb in a dark booth. */
		--btn-h-lg: 3.5rem;
	}
	:global(:root[data-text='large']) .dock {
		--btn-h-lg: 4rem;
	}
	.dock[hidden] {
		display: none;
	}
	.msg {
		display: flex;
		align-items: center;
		gap: var(--s-1h);
		flex-basis: 100%;
		margin: 0;
		padding: 0 var(--s-2);
		color: var(--warn);
		font-weight: var(--w-bold);
	}
	.peek {
		flex-basis: 100%;
		margin: 0;
		padding: 0 var(--s-2);
		overflow: hidden;
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}
	.back,
	.help,
	.now {
		display: flex;
		flex: 1 1 0;
		min-width: 0;
	}
	.help {
		flex-grow: 2;
	}
	.go {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--s-h);
		order: -1;
		flex: 1 0 100%;
		min-width: 0;
		min-height: 4.5rem;
		padding: var(--s-2) var(--s-4);
		border: 3px solid var(--acc);
		border-radius: var(--r-btn);
		font: inherit;
		cursor: pointer;
		transition:
			background-color var(--dur-swap) var(--ease-out),
			color var(--dur-swap) var(--ease-out),
			transform var(--dur-1) var(--ease-out);
	}
	/* Standby is the outline, Go is the solid: shape and word, not a colour change alone. */
	.go.is-standby {
		background: var(--sf);
		color: var(--ink);
		border-style: dashed;
	}
	.go.is-go {
		background: var(--acc);
		color: var(--btnink);
	}
	.go:active:not(:disabled) {
		transform: scale(0.98);
	}
	.go:disabled {
		cursor: progress;
		opacity: 0.7;
	}
	.go:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 3px;
	}
	.verb {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-tight);
	}
	.what {
		max-width: 100%;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	@media (min-width: 720px) {
		.dock {
			flex-wrap: nowrap;
		}
		.dock:has(.peek, .msg) {
			flex-wrap: wrap;
		}
		/* The big button keeps room for its word whatever the column: the others are as narrow as
		   their words allow (Something's wrong takes two lines). */
		.go {
			order: 0;
			flex: 3 1 0;
			min-width: 12rem;
		}
		.back {
			flex: 0 0 6.5rem;
		}
		.help {
			flex: 0 1 11rem;
		}
		.dock:not(.caller) .help,
		.dock .now {
			flex: 1 1 0;
		}
	}
	@media (max-width: 479.98px) {
		.dock {
			padding: var(--s-1);
		}
		.back {
			flex-basis: calc(50% - var(--s-1));
		}
		.help {
			order: 2;
			flex-basis: 100%;
		}
		.dock:not(.caller) > div {
			flex-basis: 100%;
		}
	}
	/* A follower on a phone: "Back to now" keeps a row of its own while browsing; under it Big
	   cue and Something's wrong share the row as equals. From 720px Big cue is the chip in the
	   Now panel's options, so the dock does not repeat it. */
	.bigc {
		display: none;
	}
	@media (max-width: 719.98px) {
		.dock:not(.caller) > .now {
			flex: 1 0 100%;
		}
		.dock:not(.caller) > .bigc,
		.dock:not(.caller) > .help {
			display: flex;
			order: 0;
			flex: 1 1 0;
			min-width: 0;
		}
	}
	/* The narrowest phones: Big cue is as wide as its words, so "Something's wrong" has room to
	   stay whole in Large text. */
	@media (max-width: 479.98px) {
		.dock:not(.caller) > .bigc {
			flex: 0 0 auto;
		}
		.dock:not(.caller) > .bigc :global(.btn),
		.dock:not(.caller) > .help :global(.btn) {
			padding-inline: var(--s-2);
		}
	}
	p {
		margin: 0;
	}
	@media (prefers-reduced-motion: reduce) {
		.go {
			transition: none;
		}
		.go:active:not(:disabled) {
			transform: none;
		}
	}
</style>
