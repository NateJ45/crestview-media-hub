<script lang="ts">
	// Needs you, the leader's page (docs/CALMER-HUB-TAKE.md build step 3, docs/DESIGN.md
	// "Coordinator overview"): the queue and nothing else. One row per piece of work, most urgent
	// first, each ending in one plain word (Fill, Answer, Approve, Open). A phone gets a plain list
	// and a row opens its decision in a sheet; from 1024px the list is on the left and the open
	// decision in a pane on the right, the first row open, the arrow keys moving down the list.
	// "Remind me later" puts a row away for this leader only (queue-snooze.ts). The numbers, the
	// lamps, the later Sundays and the rest of the old dashboard live on their own pages (see
	// DESIGN.md for where); Insights is linked once, quietly, at the foot.
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { invalidate, snapshot } from '$app/navigation';
	import { syncCheck } from '#lib/sync-words.js';
	import { adminQueue, forDesk, queueInputFrom } from '#lib/admin-queue.js';
	import { hiddenNow } from '#lib/queue-snooze.js';
	import { mergeDesks } from '#lib/team-queue.js';
	import { adminLive } from '#lib/live-context.js';
	import { can } from '#lib/capabilities.js';
	import NeedsYou from '#lib/components/admin/NeedsYou.svelte';
	import AdminHeader from './AdminHeader.svelte';
	import { fmtDay } from './format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const now = Date.now();
	const live = adminLive();
	const syncTimes = $derived({ checkedAt: data.checkedAt, changedAt: data.syncedAt });
	const check = $derived(syncCheck(syncTimes, data.loadedAt));
	// A check that finds nothing new sends no live message, so the page asks again itself.
	onMount(() => {
		const again = setInterval(() => void invalidate('rota:data'), 5 * 60_000);
		return () => clearInterval(again);
	});
	// The AV desk: Creative rows (shoots, clips) are on the Creative Today (admin-queue.ts QUEUE_DESK).
	const queue = $derived(
		forDesk(
			adminQueue(
				queueInputFrom(data, {
					enquiries: data.enquiries,
					day: fmtDay,
					sync: live?.status === 'offline' ? 'offline' : check === 'unchecked' ? 'ok' : check,
					now
				})
			),
			'av'
		)
	);
	// Someone who leads two or more teams: every desk's rows, each once (team-queue.ts).
	const allTeams = $derived(
		data.others.length ? mergeDesks('av', [{ team: 'av', items: queue }, ...data.others]) : null
	);

	// The line under the title: how many things wait on this leader (put-off rows are not counted),
	// then whether Sunday is covered, in the words the Schedule uses (sunday-cover.ts).
	const waiting = $derived(
		(allTeams ?? queue).filter((i) => !hiddenNow(i, data.snoozes[i.id], data.today)).length
	);
	const status = $derived(
		[
			waiting === 0 ? 'Nothing waiting' : `${waiting} ${waiting === 1 ? 'thing' : 'things'}`,
			data.cover?.line
		]
			.filter(Boolean)
			.join('. ') + '.'
	);

	// Back from the Schedule or a board: the filter and the open row are as they were.
	let needs = $state<ReturnType<typeof NeedsYou>>();
	type Kept = ReturnType<NonNullable<typeof needs>['capture']>;
	snapshot<Kept | undefined>({
		capture: () => needs?.capture(),
		restore: (s) => needs?.restore(s)
	});

	const insights = $derived(can(page.data.myRoles ?? [], 'health.read'));
</script>

<AdminHeader {status} phoneLede={false} />

<div class="dash today">
	<NeedsYou
		bind:this={needs}
		class="s-12"
		bare
		items={queue}
		{allTeams}
		here="av"
		cover={null}
		weeks={data.weeks}
		offers={data.offers}
		swaps={data.swaps}
		faults={data.faults}
		chatReports={data.chatReports}
		enquiries={data.enquiries}
		canEdit={data.canEdit}
		canApprove={data.canApprove}
		inTurn={data.inTurn}
		dayOf={data.dayOf}
		snoozes={data.snoozes}
		today={data.today}
		{now}
	/>
	{#if insights}
		<p class="s-12 more">
			The numbers and what changed are in <a href="/admin/health">Insights</a>.
		</p>
	{/if}
</div>

<style>
	.more {
		margin: 0;
		padding-inline: var(--s-1);
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	.more a {
		color: var(--ink2);
	}
</style>
