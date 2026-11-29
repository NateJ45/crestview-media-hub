<script lang="ts">
	// The under-18 marker: colour, icon and word together. Only ever rendered from data a
	// `minors.read` load returned, so it can never reach a volunteer's page.
	import Icon from '../Icon.svelte';
	import { Badge } from '../ui/index.js';
</script>

<Badge tone="info"><Icon name="shield" size={14} stroke={2.4} />Under 18</Badge>
