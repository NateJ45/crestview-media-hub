<script lang="ts">
	// Swaps two people agreed, waiting on a coordinator (README "Swaps"). Approving writes both
	// jobs to the Sheet, or neither; "Keep as it is" changes nothing. Both people see the answer.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { appear, leave, listFlip } from '#lib/motion.js';
	import { Button, Card } from '#lib/components/ui/index.js';
	import Icon from '../Icon.svelte';
	import type { AdminSwap } from '#lib/server/swaps.js';

	let { swaps, canApprove }: { swaps: AdminSwap[]; canApprove: boolean } = $props();
	let busy = $state('');
</script>

<Card
	title="Swaps to approve"
	titleId="swaps"
	sem="cover"
	figure={swaps.length}
	figureTone="warn"
	pad="flush"
>
	<ul class="list" aria-labelledby="swaps">
		{#each swaps as s (s.id)}
			<li animate:listFlip in:appear out:leave>
				<div class="words">
					<h3>{s.title}</h3>
					<ul class="moves">
						{#each s.moves as m (m.date + m.job)}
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
					{#if s.problem}
						<p class="problem" role="status"><Icon name="alert" size={16} /> {s.problem}</p>
					{/if}
				</div>
				{#if canApprove && s.status === 'agreed'}
					<div class="acts">
						{#if !s.problem}
							<form
								method="POST"
								action="?/approveSwap"
								use:busyEnhance={{ busy: (b) => (busy = b ? s.id : ''), toast: true }}
							>
								<input type="hidden" name="swap" value={s.id} />
								<Button type="submit" size="sm" icon="check" busy={busy === s.id}>
									Approve<span class="visually-hidden">: {s.title}</span>
								</Button>
							</form>
						{/if}
						<form method="POST" action="?/refuseSwap" use:busyEnhance={{ toast: true }}>
							<input type="hidden" name="swap" value={s.id} />
							<Button type="submit" size="sm" variant="quiet" disabled={busy === s.id}>
								Keep as it is<span class="visually-hidden">: {s.title}</span>
							</Button>
						</form>
					</div>
				{/if}
			</li>
		{/each}
	</ul>
</Card>

<style>
	.list,
	.moves {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.list > li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		padding: var(--s-3) var(--s-4);
		border-top: 1px solid var(--ln);
	}
	.list > li:first-child {
		border-top: 0;
	}
	.words {
		flex: 1 1 20rem;
		min-width: 0;
	}
	h3 {
		margin: 0 0 var(--s-1);
		font-size: var(--t-md);
	}
	.moves li {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--s-3);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.when {
		min-width: min(100%, 22rem);
	}
	.who {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		color: var(--ink);
	}
	.problem {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: var(--s-2) 0 0;
		color: var(--warn);
		font-weight: var(--w-semi);
		font-size: var(--t-sm);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
</style>
