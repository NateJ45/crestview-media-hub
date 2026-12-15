<script lang="ts">
	// A date with nothing on it: one quiet line and the way to the next service day.
	import { dayShort, servicePath } from '#lib/service-page.js';

	let { next }: { next: string | null } = $props();
</script>

<p class="none">
	No service on this date.
	{#if next}
		<a href={servicePath(next)}>Next service: {dayShort(next)}</a>
	{/if}
</p>

<style>
	.none {
		margin: 0;
		color: var(--ink2);
	}
	.none a {
		margin-inline-start: var(--s-2);
	}
</style>
