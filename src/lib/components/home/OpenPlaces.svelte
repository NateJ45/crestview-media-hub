<script lang="ts">
	// "Open to take": jobs nobody holds that the person is trained for, on days they are free
	// (`openJobsFor`). "I'll do it" is the existing `take` action (the rota at once, nobody emailed)
	// with Undo in the toast, which posts `giveBack`. Shown only when there are some.
	import { postAction } from '#lib/forms/enhance.js';
	import { toast } from '#lib/toast.svelte.js';
	import { Button } from '#lib/components/ui/index.js';
	import { serviceName } from '#lib/catalog.js';
	import { dateTile, dayDate, withAmPm } from '#lib/team.js';
	import type { OpenJob } from '#lib/server/slot-offers.js';
	import HomeSection from './HomeSection.svelte';

	let { jobs }: { jobs: OpenJob[] } = $props();

	const SHOWN = 3;
	const keyOf = (j: OpenJob) => `${j.serviceId}:${j.slot}`;
	let busy = $state<string | null>(null);
	const when = (j: OpenJob) =>
		j.special
			? j.note || 'Special service'
			: `${serviceName(j.service, j.date)}${j.time ? `, ${withAmPm(j.time)}` : ''}`;

	async function take(j: OpenJob) {
		if (busy) return;
		busy = keyOf(j);
		const fields = { id: j.serviceId, slot: j.slot };
		try {
			await postAction('/my?/take', fields);
			toast.show({
				message: `Thank you! You're on ${j.job} on ${dayDate(j.date)}.`,
				tone: 'ok',
				undo: () => postAction('/my?/giveBack', fields)
			});
		} catch (e) {
			toast.show({ message: (e as Error).message, tone: 'error' });
		}
		busy = null;
	}
</script>

{#if jobs.length}
	<HomeSection
		title="Open to take"
		count={jobs.length}
		link={jobs.length > SHOWN ? { href: '/my/open-jobs', label: 'See all' } : undefined}
	>
		<ul class="rows">
			{#each jobs.slice(0, SHOWN) as j (keyOf(j))}
				{@const t = dateTile(j.date)}
				<li class="row">
					<span class="tile" aria-hidden="true">
						<span class="m">{t.month}</span>
						<span class="d">{t.day}</span>
					</span>
					<span class="text">
						<span class="title">{j.job}</span>
						<span class="sub">{when(j)}</span>
					</span>
					<span class="act">
						<Button
							size="sm"
							variant="secondary"
							busy={busy === keyOf(j)}
							disabled={!!busy}
							onclick={() => take(j)}
						>
							I'll do it<span class="visually-hidden">: {j.job} on {dayDate(j.date)}</span>
						</Button>
					</span>
				</li>
			{/each}
		</ul>
	</HomeSection>
{/if}

<style>
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
		background: var(--sf);
		border-radius: var(--r-lg);
		box-shadow: var(--ring);
		overflow: hidden;
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: 3.5rem;
		padding: var(--s-2) var(--s-4);
	}
	.row + .row {
		border-top: var(--ring-w-1) solid var(--ln);
	}
	.tile {
		flex: none;
		width: var(--s-8);
		display: flex;
		flex-direction: column;
		align-items: center;
		line-height: var(--lh-none);
	}
	.m {
		font-size: var(--t-xs);
		color: var(--ink2);
	}
	.d {
		margin-top: var(--s-h);
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
	}
	.act {
		flex: none;
		white-space: nowrap;
	}
	.text {
		flex: 1 1 auto;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	.title {
		font-size: var(--t-base);
	}
	.sub {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
</style>
