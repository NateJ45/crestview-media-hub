<script lang="ts">
	// The one quiet line at the top of the page on the day itself: "I'm here" and "My checklist". On
	// any other day it draws nothing. The rest of "Your part" opens in the panel (`YourPart`).
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Button, StatusChip } from '#lib/components/ui/index.js';
	import type { YourPart } from '#lib/your-part.js';

	let { part }: { part: YourPart } = $props();

	const jobs = $derived(part.rota.some((r) => r.jobs.length));
</script>

{#if part.here || (part.today && jobs)}
	<div class="strip" role="group" aria-label="Today">
		{#if part.here}
			<form method="POST" action="?/here" use:busyEnhance={{ toast: true }}>
				{#if part.here.checkedInAt}
					<StatusChip state="state-confirmed" label="You are checked in" />
				{:else}
					<Button type="submit" size="sm">I'm here</Button>
				{/if}
			</form>
		{/if}
		{#if jobs}
			<Button href="/my/checklist" size="sm" variant="secondary">My checklist</Button>
		{/if}
	</div>
{/if}

<style>
	.strip {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		margin-bottom: var(--s-3);
	}
</style>
