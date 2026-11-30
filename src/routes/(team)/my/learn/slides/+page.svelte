<script lang="ts">
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import SlidesExplore from '#lib/components/slides/SlidesExplore.svelte';
	import SlidesFollow from '#lib/components/slides/SlidesFollow.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { Button, Segmented } from '#lib/components/ui/index.js';
	import { slidesTrainerChecked } from '#lib/content/slides-trainer.js';
	import { page } from '$app/state';
	import { replaceState } from '$app/navigation';

	// Explore or Try it, kept in `?mode=try` like the desk trainer; Check yourself is a drill.
	let mode = $state(page.url.searchParams.get('mode') === 'try' ? 'try' : 'explore');
	const MODES = [
		{ value: 'explore', label: 'Explore' },
		{ value: 'try', label: 'Try it' }
	];
	function setMode(m: string) {
		const url = new URL(page.url.href);
		if (m === 'try') url.searchParams.set('mode', 'try');
		else url.searchParams.delete('mode');
		replaceState(url, {});
	}
</script>

<Seo title="Slides" noindex />

<div class="page-wrap page-col">
	<AcademyHeader
		current="/my/learn/paths"
		title="Slides"
		lede="A practice version of the slides computer, not the real app. Look round it, then follow a practice service and change the words on cue."
		status={slidesTrainerChecked ? undefined : 'Being checked against the booth'}
	/>
	<div class="modes">
		<Segmented
			name="slides-mode"
			legend="How to use the slides trainer"
			options={MODES}
			bind:value={mode}
			onchange={setMode}
		/>
		<Button variant="secondary" href="/my/learn/practice/screens-on-cue" icon="target">
			Check yourself
		</Button>
	</div>
	{#if mode === 'try'}
		<SlidesFollow />
	{:else}
		<SlidesExplore />
	{/if}
</div>

<style>
	.modes {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
	}
</style>
