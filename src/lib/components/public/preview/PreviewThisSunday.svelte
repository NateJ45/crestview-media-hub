<script lang="ts">
	// The This Sunday view (the hub's /my/schedule/next): your job tile, your time, who is beside
	// you and a four-item checklist with two ticked. A small likeness of CueTile (dark face,
	// saturated label bar with icon and word), from placeholder data. Presentational only.
	import Icon from '#lib/components/Icon.svelte';
	import { previewFixture } from '#lib/content/preview-fixture.js';

	const t = previewFixture.thisSunday;
</script>

<div class="s">
	<h3>{t.title}</h3>
	<div class="tile">
		<p class="bar"><Icon name={t.jobIcon} size={16} />{t.job}</p>
		<div class="face">
			<p class="time"><Icon name="clock" size={18} />{t.time}</p>
			<p class="with"><Icon name="team" size={16} />{t.with}</p>
		</div>
	</div>
	<section class="list">
		<h4>{t.checklistTitle}</h4>
		<ul>
			{#each t.checklist as item (item.text)}
				<li class:ticked={item.ticked}>
					<span class="box">
						{#if item.ticked}<Icon name="check" size={12} stroke={3} />{/if}
					</span>
					<span>{item.text}</span>
				</li>
			{/each}
		</ul>
	</section>
</div>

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
	h3 {
		margin: 0;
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
		margin: 0;
		padding: 2.2cqw 3.4cqw;
		font-size: var(--ps-small);
		font-weight: var(--w-heavy);
		/* The job colour on navy, always with its icon and its word. */
		background: color-mix(in srgb, var(--n-cyan) 30%, var(--ps-bg));
		box-shadow: inset 0 -0.7cqw 0 var(--n-cyan); /* raw-ok: ring or stripe sized in the preview card's own width (cqw), no token */
		color: var(--ps-ink);
	}
	.face {
		display: grid;
		gap: 2cqw;
		padding: 3.6cqw;
	}
	.time,
	.with {
		display: flex;
		align-items: center;
		gap: 2cqw;
		margin: 0;
	}
	.time {
		font-size: calc(var(--ps-title) * 0.95);
		font-weight: var(--w-heavy);
		letter-spacing: var(--track-tight);
	}
	.with {
		font-size: var(--ps-text);
		color: var(--ps-quiet);
	}
	.list {
		display: grid;
		gap: 2.4cqw;
	}
	h4 {
		margin: 0;
		font-size: var(--ps-small);
		font-weight: var(--w-bold);
		color: var(--ps-quiet);
	}
	ul {
		display: grid;
		gap: 1.8cqw;
		margin: 0;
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
