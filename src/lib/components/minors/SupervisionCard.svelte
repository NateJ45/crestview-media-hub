<script lang="ts">
	// The prompts above a working page (the schedule): three whole rows at most, then "Show all"
	// (never a box that scrolls inside and cuts a row in half). Nothing at all when there are none.
	import { Button, Card } from '../ui/index.js';
	import SupervisionList from './SupervisionList.svelte';
	import type { SupervisionFlag } from '#lib/minors.js';

	const SHOWN = 3;
	let { flags }: { flags: SupervisionFlag[] } = $props();
	let all = $state(false);
	const rows = $derived(all ? flags : flags.slice(0, SHOWN));
</script>

{#if flags.length}
	<div class="supervise">
		<Card sem="supervision" title="Check supervision" figure={flags.length} pad="flush">
			<SupervisionList flags={rows} />
			{#if flags.length > SHOWN}
				<div class="more">
					<Button size="sm" variant="quiet" aria-expanded={all} onclick={() => (all = !all)}>
						{all ? 'Show fewer' : `Show all ${flags.length}`}
					</Button>
				</div>
			{/if}
		</Card>
	</div>
{/if}

<style>
	.supervise {
		margin-bottom: var(--gutter);
	}
	.more {
		padding: 0 var(--s-2);
		border-top: 1px solid var(--ln);
	}
</style>
