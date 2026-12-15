<script lang="ts">
	// "How to shoot it": one folded section per tricky situation on the field card
	// (docs/SHOOT-DAY-PLAN.md part 5, DESIGN.md "Field cards"). Each has settings to copy and a few
	// tips, in this card's own job wording. The section id is the situation key, so a shoot links
	// straight to `#candlelight`; a `#key` in the address (or a shoot's own tricky bits, `focus`)
	// opens it, and the shoot's own come first. Plain words, no warning colours.
	import { onMount } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import InlineText from '#lib/components/blocks/InlineText.svelte';
	import IconTile from '#lib/components/ui/IconTile.svelte';
	import { expand } from '#lib/motion.js';
	import type { ReadySituation } from '#lib/field-cards.js';
	import type { SituationKey } from '#lib/shot-list.js';

	let {
		situations,
		focus = [],
		job
	}: {
		situations: ReadySituation[];
		/** The shoot's own tricky bits: opened and listed first. */
		focus?: readonly SituationKey[];
		job: 'photo' | 'video';
	} = $props();

	const ordered = $derived([
		...situations.filter((s) => focus.includes(s.key)),
		...situations.filter((s) => !focus.includes(s.key))
	]);

	let open = $state<Record<string, boolean>>({});
	$effect.pre(() => {
		open = Object.fromEntries(focus.map((k) => [k, true]));
	});
	const toggle = (key: string) => (open = { ...open, [key]: !open[key] });

	function fromHash() {
		const key = decodeURIComponent(location.hash.slice(1));
		if (!situations.some((s) => s.key === key)) return;
		open = { ...open, [key]: true };
		requestAnimationFrame(() =>
			document.getElementById(key)?.scrollIntoView({ block: 'start', behavior: 'smooth' })
		);
	}
	onMount(() => {
		fromHash();
		window.addEventListener('hashchange', fromHash);
		return () => window.removeEventListener('hashchange', fromHash);
	});
</script>

<section class="sit screen-only" aria-labelledby="fc-sit-h" data-job={job}>
	<header class="sh">
		<IconTile sem="card-tricky" hue={job} size="sm" plain />
		<h2 id="fc-sit-h">How to shoot it</h2>
		<span class="note">Tricky situations</span>
	</header>
	{#each ordered as s (s.key)}
		{@const isOpen = !!open[s.key]}
		<div class="one" class:open={isOpen} id={s.key}>
			<h3 class="oh">
				<button
					type="button"
					class="btn"
					aria-expanded={isOpen}
					aria-controls={`fc-sit-${s.key}`}
					onclick={() => toggle(s.key)}
				>
					<span class="title">{s.label}</span>
					{#if focus.includes(s.key)}<span class="mine">On this shoot</span>{/if}
					<span class="chev" aria-hidden="true"><Icon name="chevron" size={16} /></span>
				</button>
			</h3>
			{#if isOpen}
				<div class="body" id={`fc-sit-${s.key}`} transition:expand>
					<p class="hint">{s.hint}</p>
					{#if s.settings.length}
						<dl class="set">
							{#each s.settings as x, i (i)}
								<div class="row">
									<dt>{x.set}</dt>
									<dd class="readout"><InlineText text={x.to} /></dd>
								</div>
							{/each}
						</dl>
					{/if}
					<ul class="tips" role="list">
						{#each s.tips as t, i (i)}
							<li>
								<span class="dot" aria-hidden="true"></span>
								<p><InlineText text={t} /></p>
							</li>
						{/each}
					</ul>
				</div>
			{/if}
		</div>
	{/each}
</section>

<style>
	.sit {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		--fc: var(--photo);
		--fc-solid: var(--photosolid);
	}
	.sit[data-job='video'] {
		--fc: var(--video);
		--fc-solid: var(--videosolid);
	}
	.sh {
		display: flex;
		align-items: center;
		gap: var(--s-2h);
	}
	.sh h2 {
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-head);
	}
	.note {
		margin-left: auto;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.one {
		background: var(--sf);
		border: var(--ring-w-1) solid var(--ln);
		border-radius: var(--r-xl);
		overflow: hidden;
		scroll-margin-top: var(--s-6);
		transition: border-color var(--dur-2) var(--ease-out);
	}
	.one.open {
		border-color: var(--ln2);
	}
	.oh {
		margin: 0;
		font-size: inherit;
	}
	.btn {
		display: flex;
		align-items: center;
		gap: var(--s-2h);
		width: 100%;
		min-height: var(--row-list);
		padding: var(--s-2) var(--s-3);
		background: none;
		border: 0;
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.btn:hover {
		background: var(--hi);
	}
	.btn:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: calc(var(--ring-w-2) * -1);
	}
	.title {
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	.mine {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.chev {
		margin-left: auto;
		display: inline-flex;
		color: var(--ink2);
		transform: rotate(90deg);
		transition: transform var(--dur-2) var(--ease-out);
	}
	.one.open .chev {
		transform: rotate(-90deg);
	}
	.body {
		padding: 0 var(--s-3) var(--s-3);
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.hint {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.set {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.row {
		flex: 1 1 calc(var(--s-6) * 4);
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		padding: var(--s-2) var(--s-2h);
		background: var(--well);
		border-radius: var(--r-lg);
		border-left: var(--s-h) solid var(--fc-solid);
	}
	dt {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	dd {
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-semi);
	}
	.tips {
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-direction: column;
	}
	.tips li {
		display: grid;
		grid-template-columns: var(--s-4) minmax(0, 1fr);
		align-items: baseline;
		padding: var(--s-2) 0;
		border-top: var(--ring-w-1) solid var(--ln);
	}
	.tips li:first-child {
		border-top: 0;
	}
	.tips p {
		margin: 0;
		line-height: var(--lh-body);
	}
	.dot {
		justify-self: center;
		width: var(--s-1h);
		height: var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--fc-solid);
		transform: translateY(calc(var(--s-1h) * -1));
	}
	@media (prefers-reduced-motion: reduce) {
		.chev,
		.one {
			transition: none;
		}
	}
</style>
