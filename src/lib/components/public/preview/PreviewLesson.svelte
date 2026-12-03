<script lang="ts">
	// A course lesson with one quiz question answered (the hub's lesson page), from placeholder
	// data. The chosen answer is marked with a tick and the word Correct; the others stay
	// quiet, never red. Presentational only.
	import Icon from '#lib/components/Icon.svelte';
	import { previewFixture } from '#lib/content/preview-fixture.js';

	const l = previewFixture.lesson;
</script>

<div class="s">
	<header>
		<p class="eyebrow">{l.eyebrow}</p>
		<div class="bar" aria-hidden="true"><span style:width="{l.progress}%"></span></div>
	</header>
	<h3>{l.title}</h3>
	<div class="read">
		{#each l.lines as line (line)}<p>{line}</p>{/each}
	</div>
	<section class="quiz">
		<p class="q">{l.question}</p>
		<ul>
			{#each l.answers as a (a.text)}
				<li class:chosen={a.chosen}>
					<span class="mark">
						{#if a.chosen}<Icon name="check" size={13} stroke={3} />{/if}
					</span>
					<span class="at">{a.text}</span>
					{#if a.chosen}<span class="ok">{l.correct}</span>{/if}
				</li>
			{/each}
		</ul>
	</section>
</div>

<style>
	.s {
		display: grid;
		align-content: start;
		gap: 3.6cqw;
		height: 100%;
		padding: var(--ps-pad);
		padding-top: 9cqw;
		box-sizing: border-box;
	}
	header {
		display: grid;
		gap: 2cqw;
	}
	.eyebrow {
		margin: 0;
		font-size: var(--ps-small);
		font-weight: var(--w-bold);
		color: var(--ps-quiet);
	}
	.bar {
		height: 1.6cqw;
		border-radius: 1cqw;
		background: var(--ps-line);
		overflow: hidden;
	}
	.bar span {
		display: block;
		height: 100%;
		border-radius: 1cqw;
		background: var(--pub-accent);
	}
	h3 {
		margin: 0;
		font-size: var(--ps-title);
		font-weight: var(--w-heavy);
		letter-spacing: var(--track-tight);
		line-height: var(--lh-tight);
	}
	.read {
		display: grid;
		gap: 2cqw;
	}
	.read p {
		margin: 0;
		font-size: var(--ps-small);
		line-height: var(--lh-body);
		color: var(--ps-quiet);
	}
	.quiz {
		display: grid;
		gap: 2.6cqw;
		padding: 3.4cqw;
		border-radius: 4cqw;
		background: var(--ps-tile);
	}
	.q {
		margin: 0;
		font-size: var(--ps-text);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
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
		gap: 2.4cqw;
		padding: 2.4cqw 2.8cqw;
		border-radius: 3cqw;
		border: 0.5cqw solid var(--ps-line);
		font-size: var(--ps-small);
		color: var(--ps-quiet);
	}
	.mark {
		display: grid;
		place-items: center;
		flex: none;
		width: 5.4cqw;
		height: 5.4cqw;
		border-radius: 50%;
		border: 0.5cqw solid var(--ps-line);
	}
	.at {
		flex: 1;
		min-width: 0;
	}
	.chosen {
		border-color: var(--pub-accent);
		background: color-mix(in srgb, var(--pub-accent) 22%, var(--ps-bg));
		color: var(--ps-ink);
		font-weight: var(--w-semi);
	}
	.chosen .mark {
		border-color: var(--pub-accent);
		background: var(--pub-accent);
		color: var(--white);
	}
	.ok {
		font-weight: var(--w-heavy);
		color: var(--ps-ink);
	}
</style>
