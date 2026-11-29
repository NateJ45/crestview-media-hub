<script lang="ts">
	// A card on the My Sundays board that can fold away: a worded Hide / Show button in its
	// header. Open on the server; a folded card is remembered on this device (localStorage,
	// optional: it renders fine without it).
	import { onMount } from 'svelte';
	import type { Snippet } from 'svelte';
	import { Button, Card } from '#lib/components/ui/index.js';
	import Collapse from '#lib/components/team/Collapse.svelte';

	let {
		id,
		title,
		sem,
		figure,
		children
	}: { id: string; title: string; sem?: string; figure?: string | number; children: Snippet } =
		$props();

	const uid = $props.id();
	const key = $derived(`cv-board-${id}`);
	let open = $state(true);

	onMount(() => {
		try {
			if (localStorage.getItem(key) === '0') open = false;
		} catch {
			/* private mode: it just starts open */
		}
	});

	function toggle() {
		open = !open;
		try {
			localStorage.setItem(key, open ? '1' : '0');
		} catch {
			/* not remembered */
		}
	}
</script>

<Card {title} {figure} {sem} pad="flush">
	{#snippet action()}
		<Button
			variant="quiet"
			aria-expanded={open}
			aria-controls="bc-{uid}"
			aria-label="{open ? 'Hide' : 'Show'} {title}"
			onclick={toggle}
		>
			{open ? 'Hide' : 'Show'}
		</Button>
	{/snippet}
	<Collapse {open} id="bc-{uid}">{@render children()}</Collapse>
</Card>
