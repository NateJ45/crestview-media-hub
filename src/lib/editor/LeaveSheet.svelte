<script lang="ts">
	// "Leave without saving?" for every editing screen that has no sheet of its own
	// (`useUnsavedGuard`, which puts this on the page the first time it is needed). Staying is the
	// filled button, and so are Esc, Close and the backdrop: only the worded button loses anything.
	import { Button, Sheet } from '#lib/components/ui/index.js';
	import { LEAVE_TITLE, LEAVE_WORDS, leaving } from './unsaved.svelte.js';

	function leave() {
		leaving.open = false;
		leaving.go();
	}
</script>

<Sheet bind:open={leaving.open} title={LEAVE_TITLE} width="narrow">
	<p>{LEAVE_WORDS}</p>
	{#snippet footer()}
		<Button type="button" onclick={() => (leaving.open = false)}>Keep editing</Button>
		<Button type="button" variant="danger" onclick={leave}>Leave without saving</Button>
	{/snippet}
</Sheet>
