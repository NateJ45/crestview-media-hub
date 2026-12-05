<script lang="ts">
	// The kit bag on a Creative item's page (docs/DESIGN.md "Kit bag"): where it is, who has it
	// and until when, with ONE button. Free: "Take it" with a "Back by" day. With you: "Bring it
	// back". With someone else: their first name and day, and for a leader "Mark as back". Past
	// due is plain words ("due back Tue 2 Dec"), never red, never a nag. Posts to /my/kit.
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { Button, Field } from '#lib/components/ui/index.js';
	import { addDays, DEFAULT_LOAN_DAYS, loanWords, MAX_LOAN_DAYS, type KitLoan } from '#lib/kit.js';
	import { toast } from '#lib/toast.svelte.js';
	import type { GearJob } from '#lib/gear.js';

	let {
		itemId,
		job,
		loan,
		today,
		canTake,
		leader
	}: {
		itemId: string;
		job: GearJob | '';
		loan: KitLoan | null;
		today: string;
		canTake: boolean;
		leader: boolean;
	} = $props();

	let busy = $state(false);
	// svelte-ignore state_referenced_locally
	let dueOn = $state(addDays(today, DEFAULT_LOAN_DAYS));
	const words = $derived(loanWords(loan, today));
	type Done = {
		result: { type: string; data?: Record<string, unknown> };
	};
	const run = (ok: string) => () => {
		busy = true;
		return async ({ result }: Done) => {
			// The action lives on /my/kit, so stay here and just refresh this page's data.
			await invalidateAll();
			busy = false;
			if (result.type === 'success') toast.show({ message: ok, tone: 'ok' });
			else if (result.type === 'failure')
				toast.show({ message: String(result.data?.message ?? 'That did not work.') });
		};
	};
</script>

<section
	class="kit"
	data-tour="kit-panel"
	aria-label="Kit bag"
	style:--edge={job ? `var(--${job})` : 'var(--ink3)'}
>
	<div class="what">
		<span class="lamp" class:out={!!loan}>
			<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
				{#if loan}
					<path d="M2 8h9M8 4.500L12 8l-4 3.500M14 3v10" />
				{:else}
					<path d="M3 6.500l5-3.500 5 3.500v6.500H3zM6.500 13V9h3v4" />
				{/if}
			</svg>
			{loan ? 'Out' : 'In'}
		</span>
		<p class="words">{words}</p>
	</div>
	{#if loan?.note}<p class="note">{loan.note}</p>{/if}

	{#if canTake && !loan}
		<form
			method="POST"
			action="/my/kit?/take"
			use:enhance={run('It is yours until the day you chose.')}
		>
			<input type="hidden" name="gear" value={itemId} />
			<Field
				label="Back by"
				id="kit-due-{itemId}"
				name="dueOn"
				type="date"
				bind:value={dueOn}
				min={today}
				max={addDays(today, MAX_LOAN_DAYS)}
			/>
			<Button type="submit" {busy} busyLabel="Taking" full>Take it</Button>
		</form>
	{:else if loan && (loan.mine || leader)}
		<form method="POST" action="/my/kit?/bring" use:enhance={run('Back in the cupboard.')}>
			<input type="hidden" name="gear" value={itemId} />
			<Button
				type="submit"
				variant={loan.mine ? 'primary' : 'secondary'}
				{busy}
				busyLabel="Saving"
				full
			>
				{loan.mine ? 'Bring it back' : 'Mark as back'}
			</Button>
		</form>
	{/if}
</section>

<style>
	.kit {
		display: grid;
		gap: var(--s-3);
		padding: var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		border: var(--ring-w-1) solid var(--bd);
		border-top: var(--ring-w-3) solid var(--edge);
		max-inline-size: 36rem;
	}
	.what {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
	}
	.lamp {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: 1.75rem;
		padding: var(--s-h) var(--s-2h);
		border-radius: var(--r-xs);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		background: var(--accbg);
		color: var(--acc);
		transition:
			background-color var(--dur-2) var(--ease-out),
			color var(--dur-2) var(--ease-out);
	}
	.lamp.out {
		background: var(--sf2);
		color: var(--ink);
	}
	.lamp svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.words {
		margin: 0;
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
		overflow-wrap: anywhere;
	}
	.note {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	form {
		display: grid;
		gap: var(--s-3);
	}
	@media (min-width: 640px) {
		form {
			grid-template-columns: minmax(0, 12rem) auto;
			align-items: end;
		}
	}
</style>
