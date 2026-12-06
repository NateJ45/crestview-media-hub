<script lang="ts" module>
	import type { OfficeId } from '#lib/faith/texts.js';

	/** The art for an office: its file name, with the Advent variant in Advent. */
	export function sceneKey(office: string, season?: string | null): string | null {
		const base: Record<OfficeId, string> = {
			morning: 'morning',
			noonday: 'noon',
			evening: 'evening',
			compline: 'night'
		};
		const key = base[office as OfficeId];
		if (!key) return null;
		return season === 'advent' ? `${key}-advent` : key;
	}
</script>

<script lang="ts">
	// The drawn scene in an office's band (DESIGN.md "Prayer reader"): the craft-studio art for the
	// four offices and their Advent variants, inline so its fills read the --scene-* tokens (app.css
	// "Office scenes") and retint in the dark theme. The sun or moon rises once on load; nothing
	// moves under reduced motion, and nothing loops. An office with no art gets the simple drawn
	// scene below, on the same properties. Decorative: the band's heading names the office. The
	// parent sets data-scene={sceneKey(...)} so the palette is in scope.
	import Morning from './scenes/Morning.svelte';
	import MorningAdvent from './scenes/MorningAdvent.svelte';
	import Noon from './scenes/Noon.svelte';
	import NoonAdvent from './scenes/NoonAdvent.svelte';
	import Evening from './scenes/Evening.svelte';
	import EveningAdvent from './scenes/EveningAdvent.svelte';
	import Night from './scenes/Night.svelte';
	import NightAdvent from './scenes/NightAdvent.svelte';

	let { scene, small = false }: { scene: string | null; small?: boolean } = $props();

	const ART = {
		morning: Morning,
		'morning-advent': MorningAdvent,
		noon: Noon,
		'noon-advent': NoonAdvent,
		evening: Evening,
		'evening-advent': EveningAdvent,
		night: Night,
		'night-advent': NightAdvent
	} as const;
	const Art = $derived(scene ? (ART[scene as keyof typeof ART] ?? null) : null);
</script>

<div class="scene" class:small aria-hidden="true">
	{#if Art}
		<Art />
	{:else}
		<!-- fallback: a horizon, two hills and a sun, flat shapes on the same properties -->
		<svg class="art" viewBox="0 0 1200 400" preserveAspectRatio="xMidYMid slice" focusable="false">
			<rect width="1200" height="400" fill="var(--scene-sky, var(--sf2))" />
			<g class="sun"><circle cx="620" cy="200" r="60" fill="var(--scene-sun, var(--bg))" /></g>
			<path d="M0 300 Q300 230 600 290 T1200 270 V400 H0Z" fill="var(--scene-hill-1, var(--ln2))" />
			<path d="M0 340 Q400 290 800 335 T1200 320 V400 H0Z" fill="var(--scene-hill-2, var(--ln))" />
			<rect y="370" width="1200" height="30" fill="var(--scene-ground, var(--bg))" />
		</svg>
	{/if}
</div>

<style>
	.scene {
		position: relative;
		/* near the art's 3:1 at every width, so the slice crop keeps the sun or moon and the horizon */
		/* Never more than about a third of the window's height: on a wide, short screen the
		   office's first words still show under the scene without a scroll. */
		height: clamp(9.5rem, min(30vw, 34dvh), 30rem);
		overflow: hidden;
		background: var(--scene-ground, var(--sf2));
	}
	.scene.small {
		height: clamp(7rem, 22vw, 15rem);
	}
	.scene :global(svg.art) {
		display: block;
		width: 100%;
		height: 100%;
	}
	/* the one-time rise: the sun or moon comes up a little and settles; transform and opacity only */
	.scene :global(.sun) {
		transform-box: view-box;
		animation: sun-rise var(--dur-scene) var(--ease-out) both;
	}
	@keyframes sun-rise {
		from {
			opacity: 0;
			transform: translateY(var(--s-12));
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.scene :global(.sun) {
			animation: none;
		}
	}
</style>
