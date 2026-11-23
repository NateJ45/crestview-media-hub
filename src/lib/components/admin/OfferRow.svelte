<script lang="ts">
	// A volunteer's "I can do this" in the overview's "Needs attention" list: "Pat offered to do
	// Camera, Sun, Dec 6" and "Put them in" (setSlot with expected '' through the acceptOffer
	// action, so a slot filled meanwhile is refused). An offer whose slot got filled another
	// way shows as such, with no button. Nobody is emailed. The answer comes back as a toast.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Badge, Button, ListRow } from '#lib/components/ui/index.js';
	import type { AdminOffer } from '#lib/server/slot-offers.js';

	let {
		offer,
		day,
		ago,
		canEdit
	}: { offer: AdminOffer; day: string; ago: string; canEdit: boolean } = $props();

	let busy = $state(false);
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
	{/snippet}
	{#snippet trailing()}
		{#if offer.status === 'open' && canEdit}
			<form
				method="POST"
				action="?/acceptOffer"
				use:busyEnhance={{ busy: (b) => (busy = b), toast: true }}
			>
				<input type="hidden" name="offer" value={offer.id} />
				<Button type="submit" size="sm" variant="secondary" icon="check" {busy}>
					Put them in<span class="visually-hidden">: {offer.person}, {offer.job}, {day}</span>
				</Button>
			</form>
		{/if}
	{/snippet}
</ListRow>
