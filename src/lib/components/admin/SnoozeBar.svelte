<script lang="ts">
	// "Remind me later" under an open Needs you decision (docs/CALMER-HUB-TAKE.md decision 6): three
	// fixed choices, never a date picker. The row leaves this leader's list (and the count) and
	// comes back by itself, never past the day it is about (queue-snooze.ts). A toast says when it
	// is back and has an Undo. Nothing is written about the work and nobody is told.
	import type { ActionResult } from '$app/forms';
	import { busyEnhance, postAction, toastFor } from '#lib/forms/enhance.js';
	import { toast } from '#lib/toast.svelte.js';
	import { fmtDay } from '#lib/admin-format.js';
	import { snoozeOptions } from '#lib/queue-snooze.js';
	import { Button } from '#lib/components/ui/index.js';

	let {
		id,
		date,
		today,
		ondone
	}: { id: string; date?: string; today: string; ondone?: () => void } = $props();

	const options = $derived(snoozeOptions(today, date));
	const uid = $props.id();
	let busy = $state(false);
	let problem = $state('');

	const after = (result: ActionResult) => {
		if (result.type !== 'success') {
			problem = toastFor(result)?.message ?? 'That did not go through. Please try again.';
			return;
		}
		problem = '';
		const until = (result.data as { until?: string } | undefined)?.until;
		ondone?.();
		toast.show({
			message: until ? `Back in your list ${fmtDay(until)}.` : 'Put off for later.',
			tone: 'ok',
			undo: () => postAction('?/bringBack', { id })
		});
	};
</script>

{#if options.length}
	<form
		class="snooze"
		data-tour="remind-later"
		method="POST"
		action="?/snooze"
		use:busyEnhance={{ busy: (b) => (busy = b), after, reset: false }}
	>
		<input type="hidden" name="id" value={id} />
		<input type="hidden" name="date" value={date ?? ''} />
		<span class="lab" id="{uid}-lab">Remind me later</span>
		<span class="opts" role="group" aria-labelledby="{uid}-lab">
			{#each options as o (o.choice)}
				<Button
					type="submit"
					name="choice"
					value={o.choice}
					size="sm"
					variant="secondary"
					disabled={busy}
					title="Back {fmtDay(o.until)}"
				>
					{o.label}
				</Button>
			{/each}
		</span>
		{#if problem}<span class="problem" role="alert">{problem}</span>{/if}
	</form>
{/if}

<style>
	.snooze {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		margin-top: var(--s-5);
		padding-top: var(--s-4);
		border-top: 1px solid var(--ln);
	}
	.lab {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.opts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.problem {
		flex-basis: 100%;
		font-size: var(--t-sm);
		color: var(--warn);
	}
</style>
