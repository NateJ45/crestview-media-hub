<script lang="ts">
	// The learning path as a trail of steps (the hub's /my/learn path), drawn from placeholder
	// data. Done steps carry a tick and the word Done, the current one is lit and says Now, the
	// ones ahead are quiet and say Next. Presentational only: no data, no stores.
	import Icon from '#lib/components/Icon.svelte';
	import { previewFixture } from '#lib/content/preview-fixture.js';

	const p = previewFixture.path;
</script>

<div class="s">
	<header>
		<p class="job"><span class="jicon"><Icon name="mic" size={14} /></span>{p.job}</p>
		<h3>{p.title}</h3>
		<p class="sub">{p.sub}</p>
	</header>
	<ol class="trail">
		{#each p.steps as step, i (i)}
			<li class={step.state}>
				<span class="node">
					{#if step.state === 'done'}<Icon name="check" size={13} stroke={3} />{:else}{i + 1}{/if}
				</span>
				<span class="body">
					<span class="t">{step.title}</span>
					<span class="w">{p.stateWords[step.state]}</span>
				</span>
			</li>
		{/each}
	</ol>
</div>

<style>
	.s {
		display: grid;
		grid-template-rows: auto 1fr;
		gap: 4cqw;
		height: 100%;
		padding: var(--ps-pad);
		padding-top: 9cqw;
		box-sizing: border-box;
	}
	header {
		display: grid;
		gap: 1.2cqw;
	}
	.job {
		display: inline-flex;
		align-items: center;
		gap: 1.8cqw;
		margin: 0;
		font-size: var(--ps-small);
		font-weight: var(--w-bold);
		color: var(--n-cyan);
	}
	.jicon {
		display: grid;
		place-items: center;
	}
	h3 {
		margin: 0;
		font-size: var(--ps-title);
		font-weight: var(--w-heavy);
		letter-spacing: var(--track-tight);
		line-height: var(--lh-tight);
	}
	.sub {
		margin: 0;
		font-size: var(--ps-small);
		color: var(--ps-quiet);
	}
	.trail {
		position: relative;
		display: grid;
		align-content: start;
		gap: 2.6cqw;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	/* The trail line runs behind the nodes. */
	.trail::before {
		content: '';
		position: absolute;
		left: 4.6cqw;
		top: 4cqw;
		bottom: 8cqw;
		width: 0.7cqw;
		border-radius: 1cqw;
		background: var(--ps-line);
	}
	li {
		position: relative;
		display: flex;
		align-items: center;
		gap: 3.4cqw;
		padding: 2.4cqw 3cqw 2.4cqw 0;
		border-radius: 3.4cqw;
	}
	.node {
		position: relative;
		z-index: 1;
		display: grid;
		place-items: center;
		flex: none;
		width: 9.6cqw;
		height: 9.6cqw;
		border-radius: 50%;
		border: 0.7cqw solid var(--ps-line);
		background: var(--ps-bg);
		font-size: var(--ps-small);
		font-weight: var(--w-bold);
		color: var(--ps-quiet);
	}
	.body {
		display: grid;
		gap: 0.4cqw;
		min-width: 0;
	}
	.t {
		font-size: var(--ps-text);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
	}
	.w {
		font-size: var(--ps-small);
		font-weight: var(--w-bold);
		color: var(--ps-quiet);
	}
	.done .node {
		background: color-mix(in srgb, var(--pub-accent) 55%, var(--ps-bg));
		border-color: var(--pub-accent);
		color: var(--ps-ink);
	}
	.done .t {
		color: var(--ps-quiet);
	}
	.now {
		margin-left: -2cqw;
		padding-left: 2cqw;
		background: color-mix(in srgb, var(--pub-accent) 22%, var(--ps-bg));
		box-shadow: inset 0 0 0 0.6cqw var(--pub-accent); /* raw-ok: ring or stripe sized in the preview card's own width (cqw), no token */
	}
	.now .node {
		border-color: var(--pub-accent);
		background: var(--pub-accent);
		color: var(--white);
		/* A plain ring, not a glow. */
		box-shadow: 0 0 0 1.2cqw color-mix(in srgb, var(--pub-accent) 30%, transparent); /* raw-ok: ring or stripe sized in the preview card's own width (cqw), no token */
	}
	.now .w {
		color: var(--ps-ink);
	}
	.next .t {
		color: var(--ps-quiet);
	}
</style>
