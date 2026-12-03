<script lang="ts">
	// "Ask in turn" while it runs, for a coordinator (rota.read): who is being asked now and how
	// long they have, who was asked before and how it went, who started it, and Stop. A volunteer
	// never sees this (they see only their own ask on My Sundays). The supervision line is the
	// usual calm prompt, set only for a viewer with minors.read; the cascade skips nobody.
	// DESIGN.md "Ask in turn".
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Button, IconTile } from '#lib/components/ui/index.js';
	import { askedBefore, currentStep, leftWords, type CascadeView } from '#lib/cover-cascade.js';
	import { fmtAgo } from '../../../routes/(admin)/admin/format.js';

	let {
		cascade,
		canEdit,
		now,
		key
	}: { cascade: CascadeView; canEdit: boolean; now: number; key: string } = $props();

	let busy = $state(false);
	const opts = { toast: true, busy: (b: boolean) => (busy = b) };
	const cur = $derived(currentStep(cascade));
	const before = $derived(askedBefore(cascade));
	const since = $derived.by(() => {
		const w = fmtAgo(cascade.startedAt, now);
		return w.charAt(0).toLowerCase() + w.slice(1);
	});
</script>

<div class="turn" data-tour="in-turn">
	<IconTile sem="need-inturn" size="sm" />
	<div class="txt">
		<p class="lead">
			{#if cur}
				Asking <strong>{cur.name}</strong> now, {leftWords(cur.expiresAt, now)}.
			{:else}
				Asking in turn. The next person is asked in the morning.
			{/if}
		</p>
		<p class="sub">
			{before ? `Asked before: ${before}.` : 'First in the list.'} Started by {cascade.startedBy}, {since}.
			Nobody is emailed.
		</p>
		{#if cascade.supervise && cur}
			<p class="sub supervise">
				<IconTile sem="supervision" size="sm" />
				<span>Check supervision: {cur.name} is under 18 on this day.</span>
			</p>
		{/if}
	</div>
	{#if canEdit}
		<form method="POST" action="?/stopInTurn" use:busyEnhance={opts}>
			<input type="hidden" name="cascade" value={cascade.id} />
			<input type="hidden" name="key" value={key} />
			<Button type="submit" size="sm" variant="secondary" {busy}>
				Stop asking<span class="visually-hidden"> in turn</span>
			</Button>
		</form>
	{/if}
</div>

<style>
	.turn {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--s-2) var(--s-3);
	}
	.txt {
		display: flex;
		flex-direction: column;
		gap: var(--s-h);
		flex: 1 1 14rem;
		min-width: 0;
	}
	.lead,
	.sub {
		margin: 0;
	}
	.lead {
		color: var(--ink2);
	}
	.lead strong {
		color: var(--ink);
	}
	.sub {
		color: var(--ink2);
		font-size: var(--t-sm);
		display: block;
	}
	.supervise {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin-top: var(--s-1);
	}
	form {
		display: contents;
	}
</style>
