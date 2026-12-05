<script lang="ts">
	// Chat settings from the cog in the rail's user panel: a small sheet of self-contained
	// sections (each its own component with its own server action), so a fuller settings menu
	// can gather them later. The rest of a person's settings stay on /my/settings.
	import Button from '../../ui/Button.svelte';
	import Sheet from '../../ui/Sheet.svelte';
	import PresenceSection from './PresenceSection.svelte';

	let { open = $bindable(false) }: { open?: boolean } = $props();
</script>

<Sheet bind:open title="Chat settings" width="narrow">
	<div class="secs">
		<PresenceSection />
	</div>
	{#snippet footer()}
		<Button variant="secondary" href="/my/settings">All your settings</Button>
		<Button onclick={() => (open = false)}>Done</Button>
	{/snippet}
</Sheet>

<style>
	.secs {
		display: grid;
		gap: var(--s-6);
	}
</style>
