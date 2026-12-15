<script lang="ts">
	// The next Sunday for no signal: services, times, rooms and who is on each job. When the hub
	// cannot be reached it says "Saved copy from <time>" (DESIGN.md "Next Sunday offline").
	import { serviceName } from '#lib/catalog.js';
	import { onMount } from 'svelte';
	import { invalidate } from '$app/navigation';
	import { CHURCH_TZ } from '#lib/service-status.js';
	import { dayDate, withAmPm } from '#lib/team.js';
	import { rise } from '#lib/motion.js';
	import {
		Badge,
		Card,
		EmptyState,
		JobCell,
		PageHeader,
		StatusChip
	} from '#lib/components/ui/index.js';
	import type { NextDay } from '#lib/next-sunday.js';

	type Job = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';

	let { data }: { data: { days: NextDay[]; madeAt: string } } = $props();
	let saved = $state(false);

	const stamp = $derived(
		new Date(data.madeAt).toLocaleString('en-US', {
			timeZone: CHURCH_TZ,
			weekday: 'long',
			month: 'short',
			day: 'numeric',
			hour: 'numeric',
			minute: '2-digit'
		})
	);

	/** Can the hub be reached? The service worker marks its own saved answer x-cv-offline. */
	async function check() {
		try {
			const res = await fetch('/my/next-sunday/__data.json', { cache: 'no-store' });
			saved = !res.ok || res.headers.get('x-cv-offline') === '1';
		} catch {
			saved = true;
		}
		// A saved copy on screen with the hub back: swap in the fresh one.
		if (!saved && Date.now() - Date.parse(data.madeAt) > 120_000)
			await invalidate('next-sunday:data');
	}

	onMount(() => {
		void check();
		const again = () => void check();
		addEventListener('online', again);
		addEventListener('offline', again);
		return () => {
			removeEventListener('online', again);
			removeEventListener('offline', again);
		};
	});
</script>

<div class="page-wrap next">
	<PageHeader title="Next Sunday" lede="Kept on this phone for when there is no signal." />
	{#if saved}
		<p class="saved" role="status" in:rise>
			Saved copy from {stamp}. Changes made since then are not shown.
		</p>
	{/if}
	{#each data.days as day (day.id)}
		<Card title={dayDate(day.date)}>
			{#if day.special || day.note}
				<p class="cluster">
					{#if day.special}<Badge tone="info">Special</Badge>{/if}
					{#if day.note}<span>{day.note}</span>{/if}
				</p>
			{/if}
			<div class="services">
				{#each day.groups as g (g.service)}
					<section>
						{#if !(day.special && day.groups.filter((x) => x.service !== 'Both services').length <= 1)}<h3>
								{serviceName(g.service)}
							</h3>{/if}
						<p class="where">
							{[g.time ? withAmPm(g.time) : '', g.room].filter(Boolean).join(', ')}
						</p>
						<ul>
							{#each g.jobs as j (j.job)}
								<li class:mine={j.mine}>
									<JobCell job={j.tone as Job} name={j.job} />
									{#if j.name}
										<span>{j.name}{j.mine ? ' (you)' : ''}</span>
									{:else}
										<StatusChip state="state-needed" variant="dashed" />
									{/if}
								</li>
							{/each}
						</ul>
					</section>
				{/each}
			</div>
			{#if day.standby || day.learning}
				<p class="cluster">
					{#if day.standby}<span>Standby: {day.standby}</span>{/if}
					{#if day.learning}<span>Learning: {day.learning}</span>{/if}
				</p>
			{/if}
		</Card>
	{:else}
		<EmptyState title="No services coming up" />
	{/each}
</div>

<style>
	.next {
		display: grid;
		gap: var(--gutter);
	}
	.saved {
		margin: 0;
		padding: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--accbg);
		color: var(--acc);
		font-weight: var(--w-semi);
	}
	.services {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(17rem, 100%), 1fr));
		gap: var(--s-4) var(--s-6);
		align-items: start;
	}
	section {
		min-width: 0;
	}
	h3 {
		margin: 0;
		font-size: var(--t-md);
	}
	.where {
		margin: 0 0 var(--s-2);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		min-height: var(--tap);
	}
	li.mine {
		font-weight: var(--w-bold);
	}
</style>
