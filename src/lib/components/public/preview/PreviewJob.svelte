<script lang="ts">
	// One job's This Sunday screen, for the phone on its job card (2026-12-03): the job tile in
	// the job's own colour (`--c`, set by the card) with its icon and word, the arrive time, and
	// that job's four-item checklist with the first two ticked. Placeholder data only
	// (`previewFixture.jobs`); a job the fixture does not know draws nothing. Presentational.
	import type { ComponentProps } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { previewFixture } from '#lib/content/preview-fixture.js';

	type IconName = ComponentProps<typeof Icon>['name'];
	let { job, name, icon }: { job: string; name: string; icon: IconName } = $props();
	const data = $derived(previewFixture.jobs[job]);
</script>

{#if data}
	<div class="s">
		<h3>{previewFixture.thisSunday.title}</h3>
		<div class="tile">
			<p class="bar"><Icon name={icon} size={16} />{name}</p>
			<p class="time"><Icon name="clock" size={16} />{data.arrive}</p>
		</div>
		<section class="list">
			<h4>{previewFixture.thisSunday.checklistTitle}</h4>
			<ul>
				{#each data.checklist as item, i (item)}
					<li class:ticked={i < previewFixture.jobTicked}>
						<span class="box">
							{#if i < previewFixture.jobTicked}<Icon name="check" size={12} stroke={3} />{/if}
						</span>
						<span>{item}</span>
					</li>
				{/each}
			</ul>
		</section>
	</div>
{/if}

<style>
	.s {
		display: grid;
		align-content: start;
		gap: 4cqw;
		height: 100%;
		padding: var(--ps-pad);
		padding-top: 9cqw;
		box-sizing: border-box;
	}
	h3,
	h4,
	p,
	ul {
		margin: 0;
	}
	h3 {
		font-size: var(--ps-title);
		font-weight: var(--w-heavy);
		letter-spacing: var(--track-tight);
	}
	.tile {
		overflow: hidden;
		border-radius: 4cqw;
		background: var(--ps-tile);
	}
	.bar {
		display: flex;
		align-items: center;
		gap: 2cqw;
		padding: 2.2cqw 3.4cqw;
		font-size: var(--ps-small);
		font-weight: var(--w-heavy);
		/* The job colour on navy, always with its icon and its word. */
		background: color-mix(in srgb, var(--c, var(--n-cyan)) 34%, var(--ps-bg));
		box-shadow: inset 0 -0.7cqw 0 var(--c, var(--n-cyan)); /* raw-ok: ring or stripe sized in the preview card's own width (cqw), no token */
	}
	.time {
		display: flex;
		align-items: center;
		gap: 2cqw;
		padding: 3.4cqw;
		font-size: calc(var(--ps-title) * 0.9);
		font-weight: var(--w-heavy);
		letter-spacing: var(--track-tight);
	}
	.list {
		display: grid;
		gap: 2.4cqw;
	}
	h4 {
		font-size: var(--ps-small);
		font-weight: var(--w-bold);
		color: var(--ps-quiet);
	}
	ul {
		display: grid;
		gap: 1.8cqw;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: 2.6cqw;
		padding: 2.6cqw 3cqw;
		border-radius: 3cqw;
		background: var(--ps-tile);
		font-size: var(--ps-small);
	}
	.box {
		display: grid;
		place-items: center;
		flex: none;
		width: 5.2cqw;
		height: 5.2cqw;
		border-radius: 1.4cqw;
		border: 0.5cqw solid var(--ps-line);
	}
	.ticked {
		color: var(--ps-quiet);
	}
	.ticked .box {
		border-color: var(--pub-accent);
		background: var(--pub-accent);
		color: var(--white);
	}
</style>
