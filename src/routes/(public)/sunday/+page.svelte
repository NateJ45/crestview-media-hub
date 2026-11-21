<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import JoinPrompt from '#lib/components/public/JoinPrompt.svelte';
	import { Badge, Button, Card, PageHeader } from '#lib/components/ui/index.js';
	import {
		jobs,
		livestreamUrl,
		streamedService,
		thisSunday as fallbackSunday
	} from '#lib/content/hub.js';
	const thisSunday = $derived(page.data.sunday ?? fallbackSunday);
	import { sundaySteps, type Crew } from '#lib/content/sunday.js';
	import { reveal } from '#lib/motion.js';

	const live = $derived(streamedService(thisSunday.services));
	const crewName = (c: Crew) =>
		c === 'team' ? 'Whole team' : (jobs.find((j) => j.key === c)?.name ?? c);
	const solid = (c: Crew) => (c === 'team' ? 'var(--acc)' : `var(--${c}solid)`);
	const tone = (c: Crew) => (c === 'team' ? 'info' : c);
	const toneOf = (name: string) => (name === 'Traditional' ? 'svcT' : 'svcC');
</script>

<Seo
	title="How a Sunday comes together"
	description="Follow a Sunday from setup to the last song: who does what, and when."
/>

<div class="page-wrap">
	<PageHeader
		title="How a Sunday comes together"
		lede="Most of a Sunday happens before you sit down. Here's the week, from the first slide to the live stream."
	/>

	<div class="layout">
		<ol class="timeline" aria-label="The week, step by step">
			{#each sundaySteps as step, i (step.title)}
				<li class="step" style:--c={solid(step.badge)} use:reveal={{ index: i }}>
					<span class="node" aria-hidden="true"><Icon name={step.icon} size={24} /></span>
					<Card as="div">
						<p class="when">{step.when}</p>
						<h2 class="title">{step.title}</h2>
						<p class="text">{step.text}</p>
						<p class="tags">
							{#each step.tags as tag (tag)}
								<Badge tone={tone(tag)} dot={tag !== 'team'}>{crewName(tag)}</Badge>
							{/each}
						</p>
					</Card>
				</li>
			{/each}
			{#if live}
				<li class="step end" style:--c="var(--streamsolid)">
					<span class="node" aria-hidden="true"><Icon name="live" size={24} /></span>
					<p class="end-text">Live at {live.time}. Every step has a seat for someone new.</p>
				</li>
			{/if}
		</ol>

		<aside class="side">
			<Card pad="lg" label="Sunday at a glance">
				<h2 class="side-h">Sunday at a glance</h2>
				<ul class="svc">
					{#each thisSunday.services as s (s.name)}
						<li>
							<span class="svc-time">{s.time}</span>
							<span class="svc-text">
								<Badge tone={toneOf(s.name)} dot>{s.name}</Badge>
								<span>{s.room}</span>
							</span>
						</li>
					{/each}
				</ul>
				<p class="side-text">
					You come for one service. The checklist tells you what to do and when, and someone who
					knows the job is there with you.
				</p>
				{#if live && livestreamUrl}
					<Button href={livestreamUrl} variant="secondary" icon="play" full>Watch live</Button>
				{/if}
			</Card>
		</aside>
	</div>

	<JoinPrompt
		title="Find your place in the week"
		lede="Pick the step that sounds like you and try it once, beside someone who already knows it."
	/>
</div>

<style>
	.layout {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-6);
		align-items: start;
		margin-bottom: var(--s-12);
	}
	@media (min-width: 1280px) {
		.layout {
			grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
		}
	}
	.timeline {
		position: relative;
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-5);
	}
	/* The rail that joins the steps. */
	.timeline::before {
		content: '';
		position: absolute;
		top: 24px;
		bottom: 24px;
		left: 23px;
		width: 2px;
		background: var(--ln2);
	}
	.step {
		position: relative;
		display: grid;
		grid-template-columns: 48px minmax(0, 1fr);
		gap: var(--s-3);
		align-items: start;
	}
	.node {
		position: relative;
		display: grid;
		place-items: center;
		width: 48px;
		height: 48px;
		margin-top: var(--s-4);
		border-radius: var(--r-pill);
		background: var(--c);
		color: var(--sf);
		box-shadow: 0 0 0 4px var(--bg);
		transition: transform var(--dur-2) var(--ease-spring);
	}
	@media (hover: hover) {
		.step:hover .node {
			transform: scale(1.06);
		}
	}
	.when {
		font-weight: 700;
		color: var(--ink2);
	}
	.title {
		font-family: var(--serif);
		font-weight: 600;
		font-size: var(--t-lg);
		line-height: 1.2;
		margin-top: calc(-1 * var(--s-3));
	}
	.text {
		line-height: 1.55;
		color: var(--ink2);
		text-wrap: pretty;
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.end .node {
		margin-top: 0;
	}
	.end-text {
		align-self: center;
		font-size: var(--t-md);
		font-weight: 700;
		color: var(--ink);
	}

	.side-h {
		font-family: var(--serif);
		font-weight: 600;
		font-size: var(--t-lg);
	}
	.svc {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-3);
	}
	.svc li {
		min-width: 0;
		flex-wrap: wrap;
		display: flex;
		align-items: center;
		gap: var(--s-4);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-md);
		background: var(--sf2);
	}
	.svc-time {
		font-size: var(--t-xl);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		min-width: 4.2ch;
	}
	.svc-text {
		display: grid;
		gap: var(--s-1);
		justify-items: start;
		color: var(--ink2);
	}
	.side-text {
		line-height: 1.55;
		color: var(--ink2);
	}

	@media (min-width: 1280px) {
		.side {
			position: sticky;
			top: var(--s-6);
		}
		.timeline {
			gap: var(--s-6);
		}
		.step {
			gap: var(--s-5);
		}
	}
	@media (max-width: 479px) {
		.step {
			grid-template-columns: 36px minmax(0, 1fr);
			gap: var(--s-2);
		}
		.node {
			width: 36px;
			height: 36px;
		}
		.node :global(svg) {
			width: 20px;
			height: 20px;
		}
		.timeline::before {
			left: 17px;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.node {
			transition: none;
		}
	}
</style>
