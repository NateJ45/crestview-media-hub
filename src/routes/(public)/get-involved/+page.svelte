<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import PageIntro from '#lib/components/PageIntro.svelte';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import PillLink from '#lib/components/PillLink.svelte';
	import { coordinatorList, involvedSteps, toggleOpen } from '#lib/content/involved.js';

	let open = $state(0);
	const who = coordinatorList();

	// A link to #step-2 (from the jobs page) opens that row instead of the first.
	$effect(() => {
		const n = Number(/^#step-(\d+)$/.exec(location.hash)?.[1]);
		if (n >= 1 && n <= involvedSteps.length) open = n - 1;
	});
</script>

<svelte:head><title>Get involved · Crestview Media Team</title></svelte:head>

<PageIntro title="Get involved" lede="From small to big. Every step is a fine place to stop." />

<div class="page-wrap main">
	<div class="col">
		<div class="list">
			{#each involvedSteps as step, i (step.title)}
				{@const on = i === open}
				<div class="row" class:on class:last={i === involvedSteps.length - 1}>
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
							<span class="ttl">{step.title}</span>
							<span class="arrows" aria-hidden="true">
								<span class="arrow up"><Icon name="arrow-up" stroke={2.2} /></span>
								<span class="arrow down"><Icon name="arrow-down" stroke={2.2} /></span>
							</span>
						</button>
					</h2>
					<div class="panel" id="step-{i + 1}-panel" role="region" aria-labelledby="step-{i + 1}">
						<div class="clip">
							<div class="body">
								<div class="inline-ph">
									<PhotoPlaceholder
										label={step.photoLabel}
										height="190px"
										photo={step.photo}
										sizes="(min-width: 1024px) 1px, 100vw"
										loading="eager"
									/>
								</div>
								<p>{step.text}</p>
								<p class="meta"><Icon name="clock" size={18} />{step.meta}</p>
								{#if step.link}
									<PillLink href={step.link.href}>{step.link.label}</PillLink>
								{:else}
									<p class="ask">Find {who} after any service and say you'd like to.</p>
								{/if}
							</div>
						</div>
					</div>
					<span class="fill" aria-hidden="true"></span>
				</div>
			{/each}
		</div>

		<p class="aside">
			Questions first? Find {who} after any service. Nobody will sign you up for more than you want.
		</p>
	</div>

	<!-- Wide screens: the open step's photo sits beside the list and stays in view. -->
	<div class="side" aria-hidden="true">
		<PhotoPlaceholder
			label={involvedSteps[open === -1 ? 0 : open].photoLabel}
			photo={involvedSteps[open === -1 ? 0 : open].photo}
			sizes="40vw"
			loading="eager"
		/>
	</div>
</div>

<style>
	.col {
		display: flex;
		flex-direction: column;
		gap: 18px;
		min-width: 0;
	}
	.side {
		display: none;
	}
	@media (min-width: 1024px) {
		.main {
			display: grid;
			grid-template-columns: minmax(0, 6fr) minmax(0, 5fr);
			column-gap: clamp(32px, 4vw, 64px);
			align-items: start;
		}
		.side {
			display: block;
			position: sticky;
			top: 24px;
			height: clamp(380px, 60vh, 620px);
		}
		.inline-ph {
			display: none;
		}
	}
	.list {
		background: var(--sf);
		border-radius: 18px;
		box-shadow: var(--shadow);
		padding: 4px 18px;
	}
	.row {
		position: relative;
		border-bottom: 1px solid var(--ln);
	}
	.row.last {
		border-bottom: 0;
	}
	h2 {
		font-size: inherit;
	}
	.head {
		width: 100%;
		min-height: 72px;
		padding: 12px 0;
		border: 0;
		background: none;
		cursor: pointer;
		font-family: inherit;
		color: var(--ink);
		display: flex;
		align-items: center;
		gap: 14px;
		text-align: left;
	}
	.head:focus-visible {
		outline-offset: -3px;
	}
	.num {
		width: 34px;
		height: 34px;
		border-radius: 999px;
		flex-shrink: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 16px;
		font-weight: 700;
		background: var(--avatar);
		color: var(--ink2);
	}
	.on .num {
		background: var(--band);
		color: #ffffff;
	}
	.ttl {
		flex: 1;
		min-width: 0;
		font-size: 20px;
		line-height: 1.3;
		font-weight: 600;
		transition: transform 160ms var(--press);
	}
	.on .ttl {
		font-weight: 700;
	}
	.head:active .ttl {
		transform: translateX(3px);
	}

	/* Arrow swap: the down arrow drops out and the up arrow rises in. */
	.arrows {
		position: relative;
		width: 40px;
		height: 40px;
		flex-shrink: 0;
		overflow: hidden;
		border-radius: 999px;
		color: var(--ink3);
	}
	.on .arrows {
		background: var(--accbg);
		color: var(--acc);
	}
	.arrow {
		position: absolute;
		left: 9px;
		top: 9px;
		display: flex;
		transition: transform 500ms cubic-bezier(0.24, 0.43, 0.15, 0.97);
	}
	.up {
		transform: translateY(120%) rotate(180deg);
	}
	.down {
		transform: translateY(0);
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
			grid-template-rows 1000ms cubic-bezier(0.24, 0.43, 0.15, 0.97),
			visibility 0s linear 1000ms;
	}
	.on .panel {
		grid-template-rows: 1fr;
		visibility: visible;
		transition:
			grid-template-rows 1000ms cubic-bezier(0.24, 0.43, 0.15, 0.97),
			visibility 0s;
	}
	.clip {
		overflow: hidden;
		min-height: 0;
	}
	.body {
		display: flex;
		flex-direction: column;
		gap: 14px;
		padding: 2px 0 22px;
		transform: translateY(-16px);
		transition: transform 1000ms cubic-bezier(0.24, 0.43, 0.15, 0.97);
	}
	.on .body {
		transform: translateY(0);
	}
	.body p {
		font-size: 18px;
		line-height: 1.5;
		text-wrap: pretty;
	}
	.body .meta {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 16px;
		font-weight: 600;
		color: var(--ink3);
	}
	.meta :global(svg) {
		flex-shrink: 0;
	}
	.body .ask {
		font-weight: 600;
		color: var(--ink2);
	}

	/* Border fill: the open row's rule fills in from the left. */
	.fill {
		position: absolute;
		left: 0;
		right: 0;
		bottom: -1px;
		height: 2px;
		background: var(--acc);
		transform: scaleX(0);
		transform-origin: 100% 50%;
		transition: transform 800ms cubic-bezier(0.24, 0.43, 0.15, 0.97);
	}
	.on .fill {
		transform: scaleX(1);
		transform-origin: 0% 50%;
	}
	.last .fill {
		display: none;
	}

	.aside {
		margin: 2px 4px 0;
		font-size: 17px;
		line-height: 1.5;
		color: var(--ink3);
	}
</style>
