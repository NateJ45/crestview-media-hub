<script lang="ts">
	// The coordinators' "systems" strip on Today (docs/DESIGN.md "Console feel" and "Coordinator
	// overview"): labelled lamps with their numbers, from data the page already loads. Rota sync,
	// the next Sunday's coverage, who has said "I'll be there" and the daily backup. Amber is
	// "worth a look", never red; a lamp is always beside its words and number, so it never relies
	// on colour. The page may hand a lamp a `details` snippet: that lamp becomes a button that
	// opens its detail under the strip, across its width (the confirmations lamp opens "Who has
	// confirmed", so the same numbers are not a second card). `coverTour` and `confirmTour` put a
	// tour key on those two lamps.
	import type { Snippet } from 'svelte';
	import SegMeter from '../ui/SegMeter.svelte';
	import IconTile from '../ui/IconTile.svelte';
	import Icon from '../Icon.svelte';
	import { changed, countUp } from '#lib/motion.js';
	import type { SystemLamp } from '#lib/console-systems.js';

	type Key = SystemLamp['key'];
	let {
		lamps,
		details = {},
		coverTour,
		confirmTour,
		class: extra = '',
		label = 'Systems',
		tour,
		rows = false
	}: {
		lamps: SystemLamp[];
		details?: Partial<Record<Key, Snippet>>;
		/** Tour keys for the coverage and confirmations lamps. */
		coverTour?: string;
		confirmTour?: string;
		class?: string;
		/** The strip's name for screen readers, and its tour key (the booth lamps use their own). */
		label?: string;
		tour?: string;
		/** On a phone, one card of rows in place of the tiles (the leaders' Today page). */
		rows?: boolean;
	} = $props();

	const uid = $props.id();
	let opened = $state<Key | null>(null);
	const shownDetail = $derived(opened ? details[opened] : undefined);
	const tourOf = (k: Key) =>
		k === 'cover' ? coverTour : k === 'confirm' ? confirmTour : undefined;
</script>

{#snippet face(l: SystemLamp, opens: boolean)}
	<span class="top">
		<IconTile sem={l.sem ?? `lamp-${l.key === 'cover' ? 'coverage' : l.key}`} size="sm" />
		<i class="bulb" aria-hidden="true"></i>
		<span class="lbl">{l.label}</span>
	</span>
	<span class="num readout" use:countUp>{l.readout}</span>
	<span class="words" use:changed>
		{l.words}
		{#if opens}<span class="more">
				{opened === l.key ? 'Hide who' : 'See who'}<span
					class="chev"
					class:flip={opened === l.key}
					aria-hidden="true"
				>
					<Icon name="chevron" size={16} />
				</span>
			</span>{/if}
	</span>
	{#if l.gauge}
		<SegMeter
			thin
			hideLabel
			value={l.gauge.value}
			max={l.gauge.max}
			label={l.label}
			unit={l.key === 'cover' ? 'jobs filled' : 'confirmed'}
		/>
	{/if}
{/snippet}

<section class="systems {extra}" class:rows aria-label={label} data-tour={tour ?? 'systems'}>
	<ul>
		{#each lamps as l, i (l.key)}
			{@const opens = !!details[l.key]}
			<li style:--i={i} data-tour={tourOf(l.key)}>
				{#if opens}
					<button
						type="button"
						class="sys link {l.tone}"
						class:on={opened === l.key}
						aria-expanded={opened === l.key}
						aria-controls="{uid}-detail"
						onclick={() => (opened = opened === l.key ? null : l.key)}
					>
						{@render face(l, true)}
					</button>
				{:else}
					<svelte:element
						this={l.href ? 'a' : 'div'}
						href={l.href ?? undefined}
						class="sys {l.tone}"
						class:link={!!l.href}
					>
						{@render face(l, false)}
					</svelte:element>
				{/if}
			</li>
		{/each}
	</ul>
	<div class="detail" id="{uid}-detail" hidden={!shownDetail}>
		{#if shownDetail}{@render shownDetail()}{/if}
	</div>
</section>

<style>
	.systems ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-3);
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 9.5rem), 1fr));
	}
	.sys {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		height: 100%;
		min-width: 0;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-1), var(--ring);
		color: var(--ink);
		text-decoration: none;
	}
	button.sys {
		width: 100%;
		border: 0;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.sys.on {
		box-shadow: var(--e-1), var(--ring-acc);
	}
	.more {
		display: inline-flex;
		align-items: center;
		gap: var(--s-h);
		margin-left: var(--s-1);
		color: var(--acc);
		white-space: nowrap;
	}
	.chev {
		display: inline-flex;
		transition: transform var(--dur-2) var(--press);
	}
	.chev.flip {
		transform: rotate(90deg);
	}
	.detail {
		margin-top: var(--gutter);
	}
	.detail[hidden] {
		display: none;
	}
	.link:hover {
		box-shadow: var(--e-2), var(--ring-firm);
	}
	.link:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.top {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	.bulb {
		flex: none;
		order: 1;
		margin-left: auto;
		width: 11px;
		height: 11px;
		border-radius: var(--r-hair);
		box-shadow: var(--ring-2);
	}
	.ok .bulb {
		background: var(--ok);
		box-shadow: none;
	}
	.warn .bulb {
		background: var(--warn);
		box-shadow: none;
	}
	.num {
		font-size: var(--t-xl);
		color: var(--ink);
	}
	.words {
		font-size: var(--t-sm);
		color: var(--ink2);
		font-weight: var(--w-semi);
		margin-bottom: var(--s-1);
	}
	/* Phone: four small tiles, two across, not four tall ones. */
	@media (max-width: 639.98px) {
		.systems ul {
			gap: var(--s-2);
		}
		.sys {
			padding: var(--s-2) var(--s-3);
			gap: 0;
		}
		.num {
			font-size: var(--t-lg, 1.125rem);
		}
		.words {
			margin-bottom: 0;
			display: -webkit-box;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 2;
			line-clamp: 2;
			overflow: hidden;
		}
	}
	/* Phone (2026-12-06, DESIGN.md "Leaders on a phone"): ONE card of calm rows, not four tiles
	   that each cut their words short. A row is the label over one muted line, the number at
	   the right with its lamp; the gauge repeats the number, so a phone leaves it out. */
	@media (max-width: 639.98px) {
		.rows ul {
			display: block;
			border-radius: var(--r-lg);
			background: var(--sf);
			box-shadow: var(--e-1), var(--ring);
			overflow: hidden;
		}
		.rows li + li {
			border-top: 1px solid var(--ln);
		}
		.rows .sys {
			display: grid;
			grid-template-columns: minmax(0, 1fr) auto;
			align-items: center;
			gap: var(--s-h) var(--s-3);
			min-height: var(--row-phone);
			padding: var(--s-3) var(--card-pad);
			border-radius: 0;
			background: transparent;
			box-shadow: none;
		}
		.rows .sys.on,
		.rows .link:hover {
			box-shadow: none;
			background: var(--sf2);
		}
		.rows .link:focus-visible {
			outline-offset: -3px; /* raw-ok: the ring sits inside the row */
		}
		.rows .top {
			grid-column: 1;
			color: var(--ink);
			font-size: var(--t-md);
		}
		.rows .top :global(.tile) {
			display: none;
		}
		.rows .bulb {
			order: -1;
			margin-left: 0;
		}
		.rows .num {
			grid-column: 2;
			grid-row: 1 / span 2;
			font-size: var(--t-lg);
		}
		.rows .words {
			grid-column: 1;
			margin-bottom: 0;
		}
		.rows .sys :global(.sm) {
			display: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.chev {
			transition: none;
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		li {
			animation: lamp-in var(--dur-3) var(--ease-out) both;
			animation-delay: calc(var(--i) * 50ms);
		}
	}
	@keyframes lamp-in {
		from {
			opacity: 0;
			transform: translateY(6px);
		}
	}
</style>
