<script lang="ts">
	import { scheduleWeek } from '#lib/schedule-link.js';
	import { churchDay } from '#lib/church-clock.js';
	// One agreed swap as a decision (docs/REFERENCE.md "Swaps"): what approving writes, how long it has
	// waited and when it lapses, then Approve and "Keep as it is" in the foot (`actions`, drawn by
	// the sheet's footer on a phone and the pane's foot on a desktop). Approving writes both jobs
	// to the Sheet, or neither; "Keep as it is" changes nothing and can be brought back for two
	// minutes by the leader who pressed it (`?/reopenSwap`, one guarded write). A swap that only
	// half reached the Sheet links to both Sundays in the Schedule.
	import type { ActionResult } from '$app/forms';
	import { busyEnhance, postAction, toastFor } from '#lib/forms/enhance.js';
	import { toast } from '#lib/toast.svelte.js';
	import { agoWords } from '#lib/admin-queue.js';
	import { Button } from '#lib/components/ui/index.js';
	import type { Action } from '#lib/components/ui/action.js';
	import type { AdminSwap } from '#lib/server/swaps.js';
	import Icon from '../Icon.svelte';
	import { fmtDay } from '../../../routes/(admin)/admin/format.js';

	let {
		swap,
		canApprove,
		now,
		actions = $bindable([]),
		ondone
	}: {
		swap: AdminSwap;
		canApprove: boolean;
		now: number;
		/** Approve and "Keep as it is", for the footer. */
		actions?: Action[];
		ondone?: () => void;
	} = $props();

	const uid = $props.id();
	let busy = $state<'' | 'approve' | 'keep'>('');
	let problem = $state('');
	const half = $derived(swap.status === 'half');
	const age = $derived(agoWords(swap.agreedAt, now));
	const lapses = $derived(swap.expiresAt ? fmtDay(churchDay(swap.expiresAt)) : '');
	const sundays = $derived(
		[swap.serviceId, swap.wantServiceId].filter(Boolean).map((id) => id.slice(0, 10))
	);

	function settle(which: 'approve' | 'keep') {
		return {
			busy: (b: boolean) => (busy = b ? which : ''),
			after: (result: ActionResult) => {
				const t = toastFor(result);
				if (result.type !== 'success') {
					problem = t?.message ?? 'That did not go through. Please try again.';
					return;
				}
				problem = '';
				const id = swap.id;
				ondone?.();
				if (which === 'approve') toast.show({ message: t?.message ?? 'Approved.', tone: 'ok' });
				else
					toast.show({
						message: 'Left as it was. Both of them can see that.',
						tone: 'ok',
						undoLabel: 'Bring it back',
						undo: () => postAction('?/reopenSwap', { swap: id })
					});
			}
		};
	}

	$effect(() => {
		actions =
			canApprove && swap.status === 'agreed'
				? [
						...(swap.problem
							? []
							: [
									{
										label: 'Approve',
										icon: 'check' as const,
										type: 'submit' as const,
										form: `${uid}-approve`,
										busy: busy === 'approve',
										disabled: busy === 'keep'
									}
								]),
						{
							label: 'Keep as it is',
							type: 'submit' as const,
							form: `${uid}-keep`,
							busy: busy === 'keep',
							disabled: busy === 'approve'
						}
					]
				: [];
	});
</script>

<div class="swap">
	<ul class="moves">
		{#each swap.moves as m (m.date + m.job)}
			<li>
				<span class="when">{m.date}, {m.job}</span>
				<span class="who">
					{m.from}
					<Icon name="arrow-right" size={16} />
					<span class="visually-hidden">to</span>
					<strong>{m.to}</strong>
				</span>
			</li>
		{/each}
	</ul>
	{#if !half && (age || lapses)}
		<p class="age">
			{age ? `Agreed ${age}.` : ''}
			{lapses ? `Lapses ${lapses}.` : ''}
		</p>
	{/if}
	{#if swap.problem}
		<p class="problem" role="status"><Icon name="alert" size={16} /> {swap.problem}</p>
	{/if}
	{#if half}
		<p class="links">
			{#each sundays as d (d)}
				<Button size="sm" variant="secondary" href={scheduleWeek(d)}>
					Open {fmtDay(d)} in the Schedule
				</Button>
			{/each}
		</p>
	{:else if canApprove}
		<p class="note">
			Approving changes both Sundays on the rota. Nobody is emailed. Both of them see your answer in
			the hub.
		</p>
	{/if}
	{#if problem}
		<p class="problem" role="alert"><Icon name="alert" size={16} /> {problem}</p>
	{/if}
	<form id="{uid}-approve" method="POST" action="?/approveSwap" use:busyEnhance={settle('approve')}>
		<input type="hidden" name="swap" value={swap.id} />
	</form>
	<form id="{uid}-keep" method="POST" action="?/refuseSwap" use:busyEnhance={settle('keep')}>
		<input type="hidden" name="swap" value={swap.id} />
	</form>
	<p class="foot"><a href="/admin/feedback?show=logs">Swaps decided lately</a></p>
</div>

<style>
	.swap {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.moves {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.moves li {
		display: flex;
		flex-direction: column;
		gap: var(--s-h);
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.when {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.who {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1);
	}
	p {
		margin: 0;
	}
	.age {
		color: var(--ink2);
	}
	.note,
	.foot {
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.problem {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		color: var(--warn);
		font-weight: var(--w-semi);
		font-size: var(--t-sm);
	}
	form {
		display: none;
	}
</style>
