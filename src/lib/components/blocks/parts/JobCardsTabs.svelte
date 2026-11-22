<script lang="ts">
	// The jobs page: a tab per job, its photo and panel, then a few guides for the open job.
	// A link like /jobs#tab-stream (from a home card) opens that job.
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import { fillTokens } from '#lib/blocks/tokens.js';
	import type { JobCardsBlock } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import GuideCard from '#lib/components/public/GuideCard.svelte';
	import { Badge, Button, Card, SectionHeader } from '#lib/components/ui/index.js';
	import { tryHref } from '#lib/content/involved.js';
	import { jobIcon, nextTab, tabFromHash } from '#lib/content/jobs.js';
	import { guidesFor } from '#lib/content/learn.js';
	import { vtName } from '#lib/motion.js';

	let { block }: { block: JobCardsBlock } = $props();
	const jobDetails = $derived(block.jobs);
	let tab = $state(0);
	const buttons: HTMLButtonElement[] = [];
	const job = $derived(jobDetails[tab] ?? jobDetails[0]);
	const learn = $derived(job ? guidesFor(job.key).slice(0, 3) : []);
	const headId = $derived(`${block.id}-h`);

	onMount(() => {
		const pick = () => {
			const n = tabFromHash(
				location.hash,
				jobDetails.map((j) => j.key)
			);
			if (n !== null) tab = n;
		};
		pick();
		addEventListener('hashchange', pick);
		return () => removeEventListener('hashchange', pick);
	});

	function onKeydown(event: KeyboardEvent) {
		const next = nextTab(tab, event.key, jobDetails.length);
		if (next === null) return;
		event.preventDefault();
		tab = next;
		buttons[next]?.focus();
	}
</script>

<div role="tablist" aria-label="Jobs" class="tabs">
	{#each jobDetails as j, i (j.key)}
		<button
			bind:this={buttons[i]}
			type="button"
			role="tab"
			id="tab-{j.key}"
			aria-selected={i === tab}
			aria-controls="panel-{j.key}"
			tabindex={i === tab ? 0 : -1}
			class="tab"
			class:on={i === tab}
			style:--dot="var(--{j.key}solid)"
			onclick={() => (tab = i)}
			onkeydown={onKeydown}
		>
			<span class="dot" aria-hidden="true"></span>{j.name}
		</button>
	{/each}
</div>

<div class="layout">
	<div class="stage">
		{#each jobDetails as j, i (j.key)}
			<div
				class="swap"
				class:on={i === tab}
				aria-hidden={i !== tab}
				style:view-transition-name={i === tab ? vtName('job', j.key) : undefined}
			>
				<PhotoPlaceholder
					icon={jobIcon[j.key]}
					tone={j.key}
					photo={resolvePhoto(j.photo, page.data.libraryPhotos)}
					sizes="(min-width: 1024px) 55vw, 100vw"
					loading="eager"
				/>
			</div>
		{/each}
	</div>

	<div class="panels">
		{#each jobDetails as j, i (j.key)}
			<div
				role="tabpanel"
				id="panel-{j.key}"
				aria-labelledby="tab-{j.key}"
				class="swap panel"
				class:on={i === tab}
				inert={i !== tab}
			>
				<Card job={j.key} pad="lg" label={j.name}>
					<div class="p-head">
						<span
							class="p-ic"
							style:color="var(--{j.key})"
							style:background="var(--{j.key}bg)"
							aria-hidden="true"
						>
							<Icon name={jobIcon[j.key]} size={26} />
						</span>
						<h2 class="p-name">{j.name}</h2>
						<Badge tone={j.key} dot>{j.name}</Badge>
					</div>
					<p class="text">{j.text}</p>
					<dl>
						<div>
							<dt><Icon name="clock" size={20} />Time it asks</dt>
							<dd>{j.time}{block.timeNote ? `. ${block.timeNote}` : ''}</dd>
						</div>
						<div>
							<dt><Icon name="calendar" size={20} />On a Sunday</dt>
							<dd>{j.when}</dd>
						</div>
						<div>
							<dt><Icon name="heart" size={20} />What you need to know</dt>
							<dd>{j.need}</dd>
						</div>
					</dl>
					<div class="p-act">
						<Button href="{tryHref}?job={j.key}" size="lg" iconEnd="arrow-right" full>
							{j.cta}
						</Button>
					</div>
				</Card>
			</div>
		{/each}
	</div>
</div>

{#if job}
	<section class="learn" aria-labelledby={headId}>
		<SectionHeader
			id={headId}
			title={fillTokens(block.title, { job: job.name })}
			lede={block.lede}
			link={block.link ?? undefined}
		/>
		<div class="grid-auto">
			{#each learn as g (g.href)}
				<GuideCard guide={g} showJobs={false} />
			{/each}
		</div>
	</section>
{/if}

<style>
	.tabs {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--s-2);
		padding: var(--s-1);
		margin-bottom: var(--s-6);
		border-radius: var(--r-lg);
		background: var(--sf2);
	}
	.tab {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-md);
		background: transparent;
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-base);
		font-weight: 700;
		cursor: pointer;
		transition:
			background-color var(--dur-2) var(--press),
			color var(--dur-1) var(--press),
			box-shadow var(--dur-2) var(--press),
			transform var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.tab:not(.on):hover {
			background: color-mix(in srgb, var(--sf) 60%, transparent);
			color: var(--ink);
		}
	}
	.tab:active {
		transform: scale(0.97);
	}
	.tab.on {
		background: var(--sf);
		color: var(--ink);
		box-shadow: var(--e-1);
	}
	.dot {
		width: 12px;
		height: 12px;
		border-radius: var(--r-pill);
		background: var(--dot);
		flex: none;
	}

	.layout {
		display: grid;
		gap: var(--s-4);
		margin-bottom: var(--s-12);
	}
	/* Photos and panels stack in one grid cell and cross-fade. */
	.stage,
	.panels {
		display: grid;
	}
	.swap {
		grid-area: 1 / 1;
		opacity: 0;
		visibility: hidden;
		transform: translateY(6px);
		transition:
			opacity var(--dur-3) var(--ease-out),
			transform var(--dur-3) var(--ease-out),
			visibility 0s linear var(--dur-3);
	}
	.swap.on {
		opacity: 1;
		visibility: visible;
		transform: none;
		transition:
			opacity var(--dur-3) var(--ease-out),
			transform var(--dur-3) var(--ease-out);
	}
	.stage {
		aspect-ratio: 3 / 2;
		border-radius: var(--r-xl);
		overflow: hidden;
	}
	.stage :global(.photo),
	.stage :global(.ph) {
		border-radius: var(--r-xl);
	}
	.p-head {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		flex-wrap: wrap;
		padding-top: var(--s-1);
	}
	.p-ic {
		display: inline-grid;
		place-items: center;
		width: 52px;
		height: 52px;
		border-radius: var(--r-md);
	}
	.p-name {
		font-family: var(--serif);
		font-weight: 600;
		font-size: var(--t-2xl);
		line-height: 1.1;
		margin-right: auto;
	}
	.text {
		font-size: var(--t-md);
		line-height: 1.5;
		color: var(--ink);
	}
	dl {
		display: grid;
		gap: var(--s-4);
		margin: 0;
		padding: var(--s-4) 0;
		border-top: 1px solid var(--ln);
		border-bottom: 1px solid var(--ln);
	}
	dt {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-weight: 700;
		color: var(--ink);
	}
	dt :global(svg) {
		color: var(--ink3);
	}
	dd {
		margin: var(--s-1) 0 0 28px;
		line-height: 1.5;
		color: var(--ink2);
	}
	.learn {
		display: grid;
		gap: var(--s-5);
		margin-bottom: var(--s-12);
	}

	@media (min-width: 640px) {
		.tabs {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
	@media (min-width: 1280px) {
		.layout {
			grid-template-columns: minmax(0, 11fr) minmax(0, 9fr);
			gap: var(--s-6);
			align-items: start;
		}
		.stage {
			aspect-ratio: 4 / 3;
			position: sticky;
			top: var(--s-6);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.swap,
		.swap.on {
			transition: none;
			transform: none;
		}
	}
</style>
