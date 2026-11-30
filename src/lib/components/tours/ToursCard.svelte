<script lang="ts">
	// Settings: the off switch and the way back to "Tours and help".
	import Card from '../ui/Card.svelte';
	import Button from '../ui/Button.svelte';
	import TourSwitch from './TourSwitch.svelte';
	import { tourStore } from '#lib/tours/store.svelte.js';
</script>

<div id="tours">
	<Card sem="get-set-up" title="Tours and tips">
		<TourSwitch />
		<div>
			<Button variant="secondary" icon="help" onclick={() => (tourStore.helpOpen = true)}>
				See the tours
			</Button>
		</div>
	</Card>
</div>
