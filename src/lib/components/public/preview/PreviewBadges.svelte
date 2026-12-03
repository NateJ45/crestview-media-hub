<script lang="ts">
	// The badges grid and level line (the hub's game layer), from placeholder data: five
	// earned (lit, icon and name) and four quiet outlines that say Not yet, never red. Hues are
	// the on-navy set, so they stay lit in every theme. Presentational only.
	import Icon from '#lib/components/Icon.svelte';
	import { previewFixture } from '#lib/content/preview-fixture.js';

	const b = previewFixture.badges;
</script>

<div class="s">
	<header>
		<div class="lv">
			<h3>{b.level}</h3>
			<p class="sub">{b.levelSub}</p>
		</div>
		<div class="bar" aria-hidden="true"><span style:width="{b.progress}%"></span></div>
	</header>
	<ul class="grid">
		{#each b.items as item (item.name)}
			<li class:earned={item.earned} style:--h="var(--n-{item.hue})">
				<span class="plate">
					<Icon name={item.earned ? item.icon : 'lock'} size={20} />
				</span>
				<span class="n">{item.name}</span>
				{#if !item.earned}<span class="ny">{b.notYet}</span>{/if}
			</li>
		{/each}
	</ul>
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
	header {
		display: grid;
		gap: 2.4cqw;
	}
	.lv {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 2cqw;
	}
	h3 {
		margin: 0;
		font-size: var(--ps-title);
		font-weight: var(--w-heavy);
		letter-spacing: var(--track-tight);
	}
	.sub {
		margin: 0;
		font-size: var(--ps-small);
		color: var(--ps-quiet);
	}
	.bar {
		height: 2cqw;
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
	.grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 2.4cqw;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		justify-items: center;
		align-content: start;
		gap: 1.2cqw;
		min-width: 0;
		padding: 3cqw 1.4cqw;
		border-radius: 3.4cqw;
		border: 0.5cqw dashed var(--ps-line);
		text-align: center;
		color: var(--ps-quiet);
	}
	.plate {
		display: grid;
		place-items: center;
		width: 12cqw;
		height: 12cqw;
		border-radius: 50%;
		border: 0.6cqw solid var(--ps-line);
	}
	.n {
		font-size: var(--ps-small);
		font-weight: var(--w-semi);
		line-height: var(--lh-tight);
		overflow-wrap: anywhere;
	}
	.ny {
		font-size: var(--ps-small);
		font-weight: var(--w-bold);
	}
	.earned {
		border: 0.5cqw solid color-mix(in srgb, var(--h) 70%, transparent);
		background: color-mix(in srgb, var(--h) 16%, var(--ps-bg));
		color: var(--ps-ink);
	}
	.earned .plate {
		border-color: var(--h);
		background: color-mix(in srgb, var(--h) 24%, var(--ps-bg));
		color: var(--h);
	}
</style>
