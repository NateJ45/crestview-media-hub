<script lang="ts">
	import PageIntro from '#lib/components/PageIntro.svelte';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import PillLink from '#lib/components/PillLink.svelte';
	import { jobDetails, nextTab } from '#lib/content/jobs.js';

	let tab = $state(0);
	const buttons: HTMLButtonElement[] = [];

	function onKeydown(event: KeyboardEvent) {
		const next = nextTab(tab, event.key, jobDetails.length);
		if (next === null) return;
		event.preventDefault();
		tab = next;
		buttons[next]?.focus();
	}
</script>

<svelte:head><title>Meet the jobs · Crestview Media Team</title></svelte:head>

<PageIntro
	title="Meet the jobs"
	lede="Four jobs keep a Sunday on the screens and on the stream. You can start any of them knowing nothing."
/>

<div class="page-wrap main">
	<div role="tablist" aria-label="Jobs" class="tabs">
		{#each jobDetails as job, i (job.key)}
			<button
				bind:this={buttons[i]}
				type="button"
				role="tab"
				id="tab-{job.key}"
				aria-selected={i === tab}
				aria-controls="panel-{job.key}"
				tabindex={i === tab ? 0 : -1}
				class="tab"
				class:on={i === tab}
				style:--dot="var(--{job.key}solid)"
				style:--halo="var(--{job.key}bg)"
				onclick={() => (tab = i)}
				onkeydown={onKeydown}
			>
				<span class="dot" aria-hidden="true"></span>{job.name}
			</button>
		{/each}
	</div>

	<div class="stage">
		{#each jobDetails as job, i (job.key)}
			<div class="swap" class:on={i === tab} aria-hidden={i !== tab}>
				<PhotoPlaceholder label={job.photoLabel} tone={job.key} photo={job.photo} />
			</div>
		{/each}
	</div>

	<div class="panels">
		{#each jobDetails as job, i (job.key)}
			<div
				role="tabpanel"
				id="panel-{job.key}"
				aria-labelledby="tab-{job.key}"
				class="swap panel"
				class:on={i === tab}
				inert={i !== tab}
			>
				<p class="text">{job.text}</p>
				<dl>
					<div>
						<dt style:color="var(--{job.key})">On a Sunday</dt>
						<dd>{job.when}</dd>
					</div>
					<div>
						<dt style:color="var(--{job.key})">What you need to know</dt>
						<dd>{job.need}</dd>
					</div>
				</dl>
				<PillLink href="/get-involved#step-2" bg="var(--{job.key}solid)" ink="#ffffff">
					{job.cta}
				</PillLink>
			</div>
		{/each}
	</div>

	<p class="aside">
		Not sure which one suits you? <a href="/get-involved">Watch a Sunday from the booth first.</a>
	</p>
</div>

<style>
	.main {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 18px;
		padding-top: 22px;
	}
	/* Wide screens: tabs and words on the left, the photo stage on the right. */
	@media (min-width: 1024px) {
		.main {
			grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
			grid-template-areas:
				'tabs stage'
				'panels stage'
				'aside stage';
			grid-template-rows: auto auto 1fr;
			column-gap: clamp(32px, 4vw, 64px);
			align-items: start;
		}
		.tabs {
			grid-area: tabs;
		}
		.main .stage {
			grid-area: stage;
			position: sticky;
			top: 24px;
			height: clamp(420px, 62vh, 640px);
		}
		.panels {
			grid-area: panels;
		}
		.aside {
			grid-area: aside;
		}
	}
	.tabs {
		display: flex;
		flex-wrap: wrap;
		column-gap: 22px;
		row-gap: 2px;
	}
	.tab {
		min-height: 52px;
		padding: 0;
		border: 0;
		background: none;
		cursor: pointer;
		font-family: inherit;
		font-size: 28px;
		font-weight: 500;
		letter-spacing: -0.01em;
		color: var(--ink3);
		display: flex;
		align-items: center;
		gap: 10px;
		transition:
			color 400ms cubic-bezier(0.19, 1, 0.22, 1),
			transform 160ms var(--press);
	}
	.tab:active {
		transform: scale(0.96);
	}
	.tab.on {
		color: var(--ink);
		font-weight: 600;
	}
	.dot {
		width: 12px;
		height: 12px;
		border-radius: 999px;
		flex-shrink: 0;
		background: var(--dot);
	}
	.tab.on .dot {
		box-shadow: 0 0 0 4px var(--halo);
	}

	/* The fold: the outgoing job folds up into the top edge while the new one
	   unfolds from the bottom. Visibility flips after the fold so hidden copies
	   cannot be reached. */
	.swap {
		transform: scaleY(0);
		transform-origin: 50% 0%;
		visibility: hidden;
		transition:
			transform 900ms cubic-bezier(0.645, 0.045, 0.355, 1),
			visibility 0s linear 900ms;
	}
	.swap.on {
		transform: scaleY(1);
		transform-origin: 50% 100%;
		visibility: visible;
		transition:
			transform 900ms cubic-bezier(0.645, 0.045, 0.355, 1),
			visibility 0s;
	}

	.stage {
		position: relative;
		height: 320px;
		border-radius: 18px;
		overflow: hidden;
		background: var(--ph);
	}
	.stage .swap {
		position: absolute;
		inset: 0;
	}

	.panels {
		display: grid;
	}
	.panel {
		grid-area: 1 / 1;
		display: flex;
		flex-direction: column;
		gap: 18px;
	}
	.text {
		font-size: 22px;
		line-height: 1.4;
		font-weight: 500;
		text-wrap: pretty;
	}
	dl {
		margin: 0;
		display: flex;
		flex-direction: column;
		border-top: 1px solid var(--ln);
	}
	dl div {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 12px 0;
		border-bottom: 1px solid var(--ln);
	}
	dt {
		font-size: 16px;
		font-weight: 700;
	}
	dd {
		margin: 0;
		font-size: 18px;
		line-height: 1.45;
	}
	.aside {
		margin: 6px 4px 0;
		font-size: 17px;
		line-height: 1.5;
		color: var(--ink3);
	}
	.aside a {
		font-weight: 700;
	}
</style>
