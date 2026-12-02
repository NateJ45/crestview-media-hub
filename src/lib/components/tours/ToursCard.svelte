<script lang="ts">
	// Settings: the off switch and the way back to "Tours and help". The page puts it in a
	// SettingsGroup; this is only the content.
	import Button from '../ui/Button.svelte';
	import TourSwitch from './TourSwitch.svelte';
	import { tourStore } from '#lib/tours/store.svelte.js';
</script>

<div id="tours" class="tours">
	<TourSwitch />
	<div>
		<Button variant="secondary" icon="help" onclick={() => (tourStore.helpOpen = true)}>
			See the tours
		</Button>
	</div>
</div>

<style>
	.tours {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
</style>
