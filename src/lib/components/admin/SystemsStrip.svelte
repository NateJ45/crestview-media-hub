<script lang="ts">
	// The coordinators' "systems" strip on Today (docs/DESIGN.md "Console feel"): labelled
	// lamps with their numbers, from data the page already loads. Rota sync, the next Sunday's
	// coverage, who has said "I'll be there" and the daily backup. Amber is "worth a look", never red; a lamp is
	// always beside its words and number, so it never relies on colour.
	import SegMeter from '../ui/SegMeter.svelte';
	import IconTile from '../ui/IconTile.svelte';
	import { changed, countUp } from '#lib/motion.js';
	import type { SystemLamp } from '#lib/console-systems.js';

	let { lamps, class: extra = '' }: { lamps: SystemLamp[]; class?: string } = $props();
</script>

<section class="systems {extra}" aria-label="Systems" data-tour="systems">
	<ul>
		{#each lamps as l, i (l.key)}
			<li style:--i={i}>
				<svelte:element
					this={l.href ? 'a' : 'div'}
					href={l.href ?? undefined}
					class="sys {l.tone}"
					class:link={!!l.href}
				>
					<span class="top">
						<IconTile sem="lamp-{l.key === 'cover' ? 'coverage' : l.key}" size="sm" />
						<i class="bulb" aria-hidden="true"></i>
						<span class="lbl">{l.label}</span>
					</span>
					<span class="num readout" use:countUp>{l.readout}</span>
					<span class="words" use:changed>{l.words}</span>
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
				</svelte:element>
			</li>
		{/each}
	</ul>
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
		box-shadow:
			var(--e-1),
			inset 0 0 0 1px var(--ln);
		color: var(--ink);
		text-decoration: none;
	}
	.link:hover {
		box-shadow:
			var(--e-2),
			inset 0 0 0 1px var(--ln2);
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
		font-weight: 700;
		color: var(--ink2);
	}
	.bulb {
		flex: none;
		order: 1;
		margin-left: auto;
		width: 11px;
		height: 11px;
		border-radius: 3px;
		box-shadow: inset 0 0 0 2px var(--ink3);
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
		font-weight: 600;
		margin-bottom: var(--s-1);
	}
	/* Phone: four small tiles, two across, not four tall ones. */
	@media (max-width: 639px) {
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
