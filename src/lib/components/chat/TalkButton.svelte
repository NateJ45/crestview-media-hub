<script lang="ts">
	import Button from '../ui/Button.svelte';

	let { onclick }: { onclick: () => void } = $props();
</script>

<div class="talk">
	<Button variant="secondary" icon="chat" {onclick}>Talk about this</Button>
</div>

<style>
	.talk {
		margin-top: var(--s-3);
	}
</style>
