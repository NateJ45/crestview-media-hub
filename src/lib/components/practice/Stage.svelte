<script lang="ts">
	// The drawn stage "Frame it" looks at, in world units (160 by 90): wall, floor, a lectern and
	// plain figures. Used inside an <svg>; nothing here is a photograph or anyone real.
	import type { Scene } from '#lib/practice/frame-it.js';

	let { scene }: { scene: Scene } = $props();
</script>

<rect x="-40" y="-40" width="240" height="170" class="wall" />
<rect x="-40" y="66" width="240" height="64" class="floor" />
<line x1="-40" y1="66" x2="200" y2="66" class="horizon" />
<g class="deco">
	<rect x="14" y="10" width="22" height="34" rx="11" />
	<rect x="124" y="10" width="22" height="34" rx="11" />
	<rect x="40" y="62" width="80" height="4" />
</g>
{#each scene.people as p, i (i)}
	<g class="person">
		<rect
			x={p.x - p.r * 1.35}
			y={p.y + p.r * 1.05}
			width={p.r * 2.7}
			height={66 - p.y + p.r * 0.6}
			rx={p.r}
		/>
		<circle cx={p.x} cy={p.y} r={p.r} class="head" />
		{#each scene.facing === 0 ? [-0.35, 0.35] : [scene.facing * 0.15, scene.facing * 0.55] as dx (dx)}
			<circle cx={p.x + p.r * dx} cy={p.y - p.r * 0.1} r={p.r * 0.1} class="eye" />
		{/each}
		{#if scene.facing !== 0}
			<path
				class="head"
				d="M {p.x + p.r * 0.9 * scene.facing} {p.y} l {p.r * 0.35 * scene.facing} {p.r *
					0.2} l {-p.r * 0.35 * scene.facing} {p.r * 0.2} z"
			/>
		{/if}
	</g>
{/each}

<style>
	.wall {
		/* The pretend picture keeps its own palette; the hub tokens do not apply to it. */
		--wall-fill: #2b3347;
		--floor-fill: #5a4636;
		--horizon-line: #c9a66b;
		--deco-fill: #3c4763;
		--person-fill: #6aa4e0;
		--head-fill: #e8c3a0;
		--eye-fill: #1d1a18;
		fill: var(--wall-fill);
	}
	.floor {
		fill: var(--floor-fill);
	}
	.horizon {
		stroke: var(--horizon-line);
		stroke-width: 0.8;
	}
	.deco rect {
		fill: var(--deco-fill);
	}
	.person rect {
		fill: var(--person-fill);
	}
	.person .head {
		fill: var(--head-fill);
	}
	.person .eye {
		fill: var(--eye-fill);
	}
</style>
