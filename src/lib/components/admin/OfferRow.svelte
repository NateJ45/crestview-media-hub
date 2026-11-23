<script lang="ts">
	// A volunteer's "I can do this" in the overview's "Needs attention" list: "Pat offered to do
	// Camera, Sun, Dec 6" and "Put them in" (setSlot with expected '' through the acceptOffer
	// action, so a slot filled meanwhile is refused). An offer whose slot got filled another
	// way shows as such, with no button. Nobody is emailed.
	import { enhance } from '$app/forms';
	import { invalidate } from '$app/navigation';
	import { Badge, Button, ListRow } from '#lib/components/ui/index.js';
	import { rise } from '#lib/motion.js';
	import type { AdminOffer } from '#lib/server/slot-offers.js';

	let {
		offer,
		day,
		ago,
		canEdit
	}: { offer: AdminOffer; day: string; ago: string; canEdit: boolean } = $props();

	let busy = $state(false);
	let said = $state<{ ok: boolean; text: string } | null>(null);

	function go() {
		busy = true;
		said = null;
		return async ({ result }: { result: { type: string; data?: Record<string, unknown> } }) => {
			busy = false;
			if (result.type === 'success' || result.type === 'failure') {
				said = { ok: result.type === 'success', text: String(result.data?.message ?? 'Saved.') };
				await invalidate('rota:data');
			} else {
				said = { ok: false, text: 'Something went wrong. Please try again.' };
			}
		};
	}
</script>

<ListRow
	title="{offer.person} offered to do {offer.job}, {day}"
	meta="{offer.service}. Offered {ago}. Nobody was emailed."
>
	{#snippet status()}
		{#if offer.status === 'stale'}
			<Badge tone="neutral">Filled another way</Badge>
		{:else}
			<Badge tone={offer.tone as 'sound' | 'pp' | 'stream' | 'cam'} dot>{offer.job}</Badge>
		{/if}
		{#if said}<span class="said" class:bad={!said.ok} role="status" in:rise>{said.text}</span>{/if}
	{/snippet}
	{#snippet trailing()}
		{#if offer.status === 'open' && canEdit}
			<form method="POST" action="?/acceptOffer" use:enhance={go}>
				<input type="hidden" name="offer" value={offer.id} />
				<Button type="submit" variant="secondary" icon="check" disabled={busy}>
					Put them in<span class="visually-hidden">: {offer.person}, {offer.job}, {day}</span>
				</Button>
			</form>
		{/if}
	{/snippet}
</ListRow>

<style>
	.said {
		display: block;
		margin-block-start: var(--s-1);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.said.bad {
		color: var(--badink);
	}
</style>
