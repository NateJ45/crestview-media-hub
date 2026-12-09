<script lang="ts">
	// What a failed in-app form says, in plain words.
	import { rise } from '#lib/motion.js';

	let {
		message
	}: {
		message: string;
	} = $props();
</script>

<div class="note-bad" role="alert" transition:rise>
	<p>{message}</p>
</div>
