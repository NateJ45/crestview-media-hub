<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import { Badge, Button, Card, PageHeader } from '#lib/components/ui/index.js';
	import {
		coordinatorList,
		involvedSteps,
		joinFacts,
		joinFormUrl,
		toggleOpen,
		tryHref
	} from '#lib/content/involved.js';

	let open = $state(0);
	const who = coordinatorList();

	// A link to #step-2 (from the jobs page and every "Try a Sunday") opens that row.
	$effect(() => {
		const pick = () => {
			const n = Number(/^#step-(\d+)$/.exec(location.hash)?.[1]);
			if (n >= 1 && n <= involvedSteps.length) open = n - 1;
		};
		pick();
		addEventListener('hashchange', pick);
		return () => removeEventListener('hashchange', pick);
	});
	const shownIndex = $derived(open === -1 ? 0 : open);
	const shown = $derived(involvedSteps[shownIndex]);
	// Steps with no approved photo yet get a drawn panel with this icon (never a "photo to come").
	const stepIcon = ['user', 'team', 'calendar', 'heart', 'camera'] as const;
	const isForm = (href: string) => href === joinFormUrl || href === tryHref;
</script>

<Seo
	title="Get involved"
	description="Four jobs, no experience needed. See what each one involves, then try a Sunday beside someone who knows it."
/>

<div class="page-wrap">
	<PageHeader
		title="Get involved"
		lede="From small to big. Every step is a fine place to stop, and nobody signs you up for more than you want."
	>
		{#snippet meta()}
			<Badge tone="ok">No experience needed</Badge>
			<Badge>A few Sundays a quarter, your choice</Badge>
		{/snippet}
	</PageHeader>

	<dl class="facts">
		{#each joinFacts as f (f.label)}
			<div class="fact">
				<dt>{f.label}</dt>
				<dd>{f.text}</dd>
			</div>
		{/each}
	</dl>

	<div class="main">
		<div class="col">
			<Card pad="flush" label="Five ways to get involved">
				<div class="list">
					{#each involvedSteps as step, i (step.title)}
						{@const on = i === open}
						<div class="row" class:on>
							<h2>
								<button
									type="button"
									class="head"
									id="step-{i + 1}"
									aria-expanded={on}
									aria-controls="step-{i + 1}-panel"
									onclick={() => (open = toggleOpen(open, i))}
								>
									<span class="num" aria-hidden="true">{i + 1}</span>
									<span class="ttl">
										{step.title}
										<span class="when">{step.meta}</span>
									</span>
									<span class="arrows" aria-hidden="true">
										<span class="arrow up"><Icon name="arrow-up" stroke={2.2} /></span>
										<span class="arrow down"><Icon name="arrow-down" stroke={2.2} /></span>
									</span>
								</button>
							</h2>
							<div
								class="panel"
								id="step-{i + 1}-panel"
								role="region"
								aria-labelledby="step-{i + 1}"
							>
								<div class="clip">
									<div class="body">
										<div class="inline-ph">
											<PhotoPlaceholder
												icon={stepIcon[i]}
												height="200px"
												photo={step.photo}
												sizes="(min-width: 1024px) 1px, 100vw"
												loading="eager"
											/>
										</div>
										<p>{step.text}</p>
										{#if step.link}
											<div>
												<Button
													href={step.link.href}
													variant={isForm(step.link.href) ? 'primary' : 'secondary'}
													iconEnd="arrow-right"
												>
													{step.link.label}
												</Button>
											</div>
										{:else}
											<p class="ask">
												<Icon name="user" size={20} />
												Find {who} after any service and say you'd like to.
											</p>
										{/if}
									</div>
								</div>
							</div>
						</div>
					{/each}
				</div>
			</Card>

			<Card tone="tint">
				<p class="aside">
					<strong>Ready now?</strong> <a href={tryHref}>Try a Sunday</a>: three fields, and one of
					us gets in touch. Questions first? Find {who} after any service, or watch a short video on the
					<a href="/learn">Learn page</a>.
				</p>
			</Card>
		</div>

		<!-- Wide screens: the open step's photo sits beside the list and stays in view. -->
		<div class="side" aria-hidden="true">
			{#key shown.title}
				<div class="side-ph">
					<PhotoPlaceholder
						icon={stepIcon[shownIndex]}
						photo={shown.photo}
						sizes="40vw"
						loading="eager"
					/>
				</div>
			{/key}
		</div>
	</div>
</div>

<style>
	.facts {
		display: grid;
		gap: var(--s-3);
		margin: 0 0 var(--s-8);
	}
	.fact {
		padding: var(--s-4) var(--s-5);
		border-radius: var(--r-md);
		background: var(--skybg);
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--sky) 25%, transparent);
	}
	dt {
		font-weight: 700;
		color: var(--ink);
	}
	dd {
		margin: var(--s-1) 0 0;
		line-height: 1.5;
		color: var(--ink2);
	}

	.col {
		display: grid;
		gap: var(--s-4);
		min-width: 0;
	}
	.side {
		display: none;
	}
	.list {
		padding: 0 var(--s-5);
	}
	.row {
		position: relative;
		border-bottom: 1px solid var(--ln);
	}
	.row:last-child {
		border-bottom: 0;
	}
	h2 {
		font-size: inherit;
	}
	.head {
		width: 100%;
		min-height: 80px;
		padding: var(--s-4) 0;
		border: 0;
		background: none;
		cursor: pointer;
		font-family: inherit;
		color: var(--ink);
		display: flex;
		align-items: center;
		gap: var(--s-4);
		text-align: left;
	}
	.head:focus-visible {
		outline-offset: -3px;
	}
	.num {
		width: 40px;
		height: 40px;
		border-radius: var(--r-pill);
		flex-shrink: 0;
		display: grid;
		place-items: center;
		font-size: var(--t-base);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		background: var(--sf2);
		color: var(--ink2);
		box-shadow: inset 0 0 0 1px var(--ln2);
		transition:
			background-color var(--dur-2) var(--press),
			color var(--dur-2) var(--press);
	}
	.on .num {
		background: var(--acc);
		color: var(--sf);
		box-shadow: none;
	}
	.ttl {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 2px;
		font-size: var(--t-md);
		line-height: 1.3;
		font-weight: 700;
		transition: transform var(--dur-1) var(--press);
	}
	.when {
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--ink3);
	}
	@media (hover: hover) {
		.head:hover .ttl {
			transform: translateX(3px);
		}
	}
	.head:active .ttl {
		transform: translateX(5px);
	}

	/* Arrow swap: the down arrow drops out and the up arrow rises in. */
	.arrows {
		position: relative;
		width: var(--tap);
		height: var(--tap);
		flex-shrink: 0;
		overflow: hidden;
		border-radius: var(--r-pill);
		color: var(--ink3);
		transition: background-color var(--dur-2) var(--press);
	}
	.on .arrows {
		background: var(--accbg);
		color: var(--acc);
	}
	.arrow {
		position: absolute;
		left: 11px;
		top: 11px;
		display: flex;
		transition: transform var(--dur-3) var(--ease-out);
	}
	.up {
		transform: translateY(120%) rotate(180deg);
	}
	.on .up {
		transform: translateY(0);
	}
	.on .down {
		transform: translateY(120%);
	}

	/* Height: the panel grows from 0fr to 1fr; visibility flips after it closes. */
	.panel {
		display: grid;
		grid-template-rows: 0fr;
		visibility: hidden;
		transition:
			grid-template-rows var(--dur-3) var(--ease-in-out),
			visibility 0s linear var(--dur-3);
	}
	.on .panel {
		grid-template-rows: 1fr;
		visibility: visible;
		transition:
			grid-template-rows var(--dur-3) var(--ease-in-out),
			visibility 0s;
	}
	.clip {
		overflow: hidden;
		min-height: 0;
	}
	.body {
		display: grid;
		gap: var(--s-4);
		padding: 0 0 var(--s-6) 56px;
		opacity: 0;
		transform: translateY(-8px);
		transition:
			opacity var(--dur-3) var(--ease-out),
			transform var(--dur-3) var(--ease-out);
	}
	.on .body {
		opacity: 1;
		transform: none;
	}
	.body p {
		line-height: 1.5;
		text-wrap: pretty;
	}
	.inline-ph :global(.photo),
	.inline-ph :global(.ph) {
		border-radius: var(--r-md);
	}
	.ask {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-weight: 600;
		color: var(--ink2);
	}
	.ask :global(svg) {
		flex: none;
		color: var(--ink3);
	}

	/* The open row's rule fills in from the left. */
	.row::after {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		bottom: -1px;
		height: 2px;
		background: var(--acc);
		transform: scaleX(0);
		transform-origin: 0 50%;
		transition: transform var(--dur-3) var(--ease-out);
	}
	.row.on::after {
		transform: scaleX(1);
	}
	.row:last-child::after {
		display: none;
	}

	.aside {
		line-height: 1.55;
		color: var(--ink2);
	}
	.aside strong {
		color: var(--ink);
	}
	.aside a {
		color: var(--acc);
		font-weight: 700;
	}

	@media (max-width: 479px) {
		.body {
			padding-left: 0;
		}
	}
	@media (min-width: 1280px) {
		.facts {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: var(--s-4);
		}
		.main {
			display: grid;
			grid-template-columns: minmax(0, 6fr) minmax(0, 5fr);
			gap: var(--s-8);
			align-items: start;
		}
		.side {
			display: block;
			position: sticky;
			top: var(--s-6);
			height: clamp(380px, 62vh, 640px);
		}
		.side-ph {
			height: 100%;
			animation: side-in var(--dur-3) var(--ease-out);
		}
		.side-ph :global(.photo),
		.side-ph :global(.ph) {
			border-radius: var(--r-xl);
		}
		.inline-ph {
			display: none;
		}
		.list {
			padding: 0 var(--s-6);
		}
	}
	@keyframes side-in {
		from {
			opacity: 0;
			transform: scale(0.98);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.side-ph,
		.body,
		.arrow,
		.row::after {
			animation: none;
			transition: none;
		}
	}
</style>
