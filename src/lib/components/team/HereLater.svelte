<script lang="ts">
	// "I'm here" on a day the reader is not on: instead of a bare "nothing to do", the page says
	// when they are next on (their own job, time and room, nobody else's) and where to go from
	// here. Nothing is recorded by opening it (DESIGN.md "I'm here").
	import { Button } from '#lib/components/ui/index.js';
	import CalendarPreview from './CalendarPreview.svelte';
	import type { ComponentProps } from 'svelte';

	let { next }: { next: NonNullable<ComponentProps<typeof CalendarPreview>['next']> } = $props();
</script>

<section class="later" aria-label="Your next Sunday">
	<h2>You're next on</h2>
	<CalendarPreview {next} after={false} />
	<div class="go">
		<Button variant="secondary" href="/my" icon="calendar">My Schedule</Button>
		<Button variant="quiet" href="/my/schedule" iconEnd="arrow-right">Services</Button>
	</div>
</section>

<style>
	.later {
		display: grid;
		gap: var(--s-3);
		padding-top: var(--s-4);
		border-top: 1px solid var(--ln);
	}
	h2 {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.go {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
</style>
