<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import PageIntro from '#lib/components/PageIntro.svelte';
	import PillLink from '#lib/components/PillLink.svelte';
	import { jobs, streamedService, thisSunday } from '#lib/content/hub.js';
	import { routePath, sundaySteps, type Crew } from '#lib/content/sunday.js';

	const liveAt = streamedService(thisSunday.services)?.time;
	const crewName = (c: Crew) =>
		c === 'team' ? 'Whole team' : (jobs.find((j) => j.key === c)?.name ?? c);
	const badgeColour = (c: Crew) => (c === 'team' ? 'var(--team)' : `var(--${c}solid)`);
	const tagInk = (c: Crew) => (c === 'team' ? 'var(--teamink)' : `var(--${c})`);
	const tagBg = (c: Crew) => (c === 'team' ? 'var(--teambg)' : `var(--${c}bg)`);
</script>

<svelte:head><title>How a Sunday comes together · Crestview Media Team</title></svelte:head>

<PageIntro
	title="How a Sunday comes together"
	lede="Most of a Sunday happens before you sit down. Here's the week, from the first slide to the livestream."
/>

<section class="week" aria-label="The week, step by step">
	<div class="inner">
		<div class="route-box">
			<svg class="route" aria-hidden="true" viewBox="0 0 390 1960" preserveAspectRatio="none">
				<g class="rings" fill="none" stroke-width="2" vector-effect="non-scaling-stroke">
					<ellipse cx="360" cy="260" rx="150" ry="90" />
					<ellipse cx="360" cy="260" rx="110" ry="62" />
					<ellipse cx="360" cy="260" rx="70" ry="36" />
					<ellipse cx="20" cy="1180" rx="170" ry="110" />
					<ellipse cx="20" cy="1180" rx="125" ry="78" />
					<ellipse cx="20" cy="1180" rx="80" ry="46" />
				</g>
				<defs>
					<mask id="route-reveal" maskUnits="userSpaceOnUse" x="0" y="0" width="390" height="1960">
						<path
							class="draw"
							pathLength="1"
							d={routePath}
							fill="none"
							stroke="#ffffff"
							stroke-width="16"
							vector-effect="non-scaling-stroke"
						/>
					</mask>
				</defs>
				<path
					mask="url(#route-reveal)"
					d={routePath}
					fill="none"
					stroke="var(--route)"
					stroke-width="5"
					stroke-linecap="round"
					stroke-dasharray="14 17"
					vector-effect="non-scaling-stroke"
				/>
			</svg>

			<ol class="steps">
				{#each sundaySteps as step, i (step.title)}
					<li class="card" class:right={i % 2 === 1}>
						<span class="badge" aria-hidden="true" style:background={badgeColour(step.badge)}>
							<Icon name={step.icon} size={26} />
						</span>
						<p class="when">{step.when}</p>
						<h2>{step.title}</h2>
						<p class="text">{step.text}</p>
						<p class="tags">
							{#each step.tags as tag (tag)}
								<span class="tag" style:color={tagInk(tag)} style:background={tagBg(tag)}>
									{crewName(tag)}
								</span>
							{/each}
						</p>
					</li>
				{/each}
			</ol>

			<div class="end">
				{#if liveAt}
					<span class="live"><Icon name="live" />Live at {liveAt}</span>
				{/if}
				<p>Every step has a seat for someone new.</p>
				<PillLink href="/get-involved" bg="#ffffff" ink="#032868">
					Find your place on the team
				</PillLink>
			</div>
		</div>
	</div>
</section>

<style>
	.week {
		background: var(--band);
		color: #ffffff;
	}
	/* Lines up with the page intro; the route stretches to the full width, so on
	   wide screens the cards zig-zag from edge to edge. */
	.week > .inner {
		max-width: var(--page-max);
		margin: 0 auto;
		padding: 0 var(--gutter);
	}
	.route-box {
		position: relative;
		overflow: hidden;
		padding: 40px 2px 32px;
	}
	@media (min-width: 1024px) {
		.route-box {
			padding: 56px clamp(16px, 4vw, 72px) 48px;
		}
		.route-box .card {
			width: min(440px, 40%);
		}
		.route-box .steps {
			gap: 8px;
		}
	}
	.route {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.rings {
		stroke: rgba(255, 255, 255, 0.06);
	}
	/* The one animation on this page: the route draws itself down the week. */
	.draw {
		stroke-dasharray: 1;
		animation: draw 2600ms var(--ease-out) 300ms both;
	}
	@keyframes draw {
		from {
			stroke-dashoffset: 1;
		}
	}

	.steps {
		position: relative;
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 52px;
	}
	.card {
		position: relative;
		width: min(318px, calc(100% - 12px));
		align-self: flex-start;
		transform: rotate(2deg);
		background: var(--card);
		color: var(--cardink);
		border-radius: 22px;
		/* Room under the badge so it never sits on the day line. */
		padding: 42px 22px 22px;
		box-shadow:
			0 2px 4px rgba(0, 10, 40, 0.18),
			0 18px 32px -14px rgba(0, 10, 40, 0.55);
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.card.right {
		align-self: flex-end;
		transform: rotate(-2deg);
	}
	.badge {
		position: absolute;
		top: -22px;
		right: 18px;
		width: 56px;
		height: 56px;
		border-radius: 999px;
		display: flex;
		align-items: center;
		justify-content: center;
		color: #ffffff;
		transform: rotate(8deg);
		box-shadow:
			0 0 0 4px var(--card),
			0 6px 14px -4px rgba(0, 10, 40, 0.5);
	}
	.right .badge {
		right: auto;
		left: 18px;
		transform: rotate(-8deg);
	}
	.when {
		font-family: var(--serif);
		font-size: 16px;
		font-weight: 700;
		color: var(--when);
	}
	h2 {
		font-family: var(--serif);
		font-size: 23px;
		line-height: 1.25;
	}
	.text {
		font-size: 18px;
		line-height: 1.5;
		text-wrap: pretty;
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		padding-top: 4px;
	}
	.tag {
		font-size: 15px;
		font-weight: 700;
		padding: 4px 12px;
		border-radius: 999px;
	}

	.end {
		position: relative;
		margin-top: 48px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 18px;
		text-align: center;
	}
	.live {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 10px 18px;
		border-radius: 999px;
		background: var(--streamsolid);
		color: #ffffff;
		font-size: 18px;
		font-weight: 700;
		box-shadow:
			0 0 0 4px var(--band),
			0 0 0 6px rgba(255, 255, 255, 0.35);
	}
	.end p {
		max-width: 300px;
		font-size: 18px;
		line-height: 1.45;
		color: #e4ebf6;
	}
</style>
