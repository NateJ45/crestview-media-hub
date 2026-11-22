<script lang="ts">
	// The "come and try it" prompt at the foot of every public page: what it is, the
	// time it asks, how to start, and one clear next step. `primary` false makes the
	// button secondary on a page whose own primary action sits higher up the same view.
	import { Button } from '#lib/components/ui/index.js';
	import { coordinatorList, joinFacts, tryHref } from '#lib/content/involved.js';
	import { reveal } from '#lib/motion.js';

	let {
		title = 'Come and try a Sunday',
		lede = 'Nobody starts knowing how. You sit beside someone who does, and see if you like it.',
		primary = true,
		id = 'join-h',
		facts = joinFacts.map((f) => ({ title: f.label, text: f.text })),
		button = { label: 'Try a Sunday', href: tryHref },
		ask = `Questions first? Find ${coordinatorList()} after any service.`
	}: {
		title?: string;
		lede?: string;
		primary?: boolean;
		id?: string;
		/** The three facts; a cta block passes its own (default: joinFacts). */
		facts?: { title: string; text: string }[];
		button?: { label: string; href: string };
		ask?: string;
	} = $props();
</script>

<section class="join" aria-labelledby={id} use:reveal>
	<div class="head">
		<h2 {id}>{title}</h2>
		<p class="lede">{lede}</p>
	</div>
	<dl class="facts">
		{#each facts as f, i (f.title)}
			<div class="fact">
				<dt><span class="n" aria-hidden="true">{i + 1}</span>{f.title}</dt>
				<dd>{f.text}</dd>
			</div>
		{/each}
	</dl>
	<div class="act">
		<Button
			href={button.href}
			variant={primary ? 'primary' : 'secondary'}
			size="lg"
			iconEnd="arrow-right"
		>
			{button.label}
		</Button>
		{#if ask}<p class="ask">{ask}</p>{/if}
	</div>
</section>

<style>
	.join {
		display: grid;
		gap: var(--s-6);
		padding: var(--s-6) var(--s-5);
		border-radius: var(--r-lg);
		background: var(--skybg);
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--sky) 28%, transparent);
	}
	.head {
		display: grid;
		gap: var(--s-2);
		max-width: 40rem;
	}
	h2 {
		font-family: var(--serif);
		font-weight: 600;
		font-size: var(--t-2xl);
		line-height: 1.15;
		color: var(--ink);
	}
	.lede {
		font-size: var(--t-md);
		line-height: 1.45;
		color: var(--ink2);
	}
	.facts {
		display: grid;
		gap: var(--s-3);
		margin: 0;
	}
	.fact {
		display: grid;
		gap: var(--s-1);
		padding: var(--s-4);
		border-radius: var(--r-md);
		background: var(--sf);
		box-shadow: var(--e-1);
	}
	dt {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-weight: 700;
		font-size: var(--t-base);
		color: var(--ink);
	}
	.n {
		display: inline-grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: var(--r-pill);
		background: var(--acc);
		color: var(--sf);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
	}
	dd {
		margin: 0;
		font-size: var(--t-base);
		line-height: 1.5;
		color: var(--ink2);
	}
	.act {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3) var(--s-5);
	}
	.ask {
		font-size: var(--t-base);
		color: var(--ink2);
	}
	@media (min-width: 1024px) {
		.join {
			padding: var(--s-8);
		}
	}
	@media (min-width: 1280px) {
		.facts {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: var(--s-4);
		}
	}
</style>
