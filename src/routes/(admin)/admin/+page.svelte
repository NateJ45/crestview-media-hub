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
	import { adminQueue, forDesk, queueInputFrom, type QueueTeam } from '#lib/admin-queue.js';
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
	// The AV rows (admin-queue.ts QUEUE_DESK); none for someone who leads only Creative.
	const avRows = $derived(
		!data.leadsAv
			? []
			: forDesk(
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
	const creative = $derived(data.creative);
	const queue = $derived(data.leadsAv ? avRows : (creative?.items ?? []));
	const worship = $derived(data.others.filter((o) => o.team === 'worship'));
	// Someone who sees two or more teams: every desk's rows, each once (team-queue.ts). AV and
	// Creative rows are both settled here; a Worship row opens its own page.
	const allTeams = $derived(
		(data.leadsAv && creative) || worship.length
			? mergeDesks(
					['av', 'creative'],
					[
						...(data.leadsAv ? [{ team: 'av' as const, items: avRows }] : []),
						...(creative ? [{ team: 'creative' as const, items: creative.items }] : []),
						...worship
					]
				)
			: null
	);
	/** What this person may change on a row: each team's own rule, never the other team's. */
	const may = (teams: readonly QueueTeam[]) => {
		const mine = teams.length ? teams : data.leadsAv ? ['av'] : ['creative'];
		return {
			edit:
				(mine.includes('av') && data.canEdit) || (mine.includes('creative') && !!creative?.canEdit),
			approve:
				(mine.includes('av') && data.canApprove) ||
				(mine.includes('creative') && !!creative?.canApprove)
		};
	};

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

<AdminHeader {status} quiet />

<div class="dash today">
	<NeedsYou
		bind:this={needs}
		class="s-12"
		bare
		items={queue}
		{allTeams}
		cover={null}
		weeks={[...data.weeks, ...(creative?.weeks ?? [])]}
		offers={data.offers}
		swaps={[...data.swaps, ...(creative?.swaps ?? [])]}
		faults={data.faults}
		chatReports={data.chatReports}
		enquiries={[...data.enquiries, ...(creative?.enquiries ?? [])]}
		{may}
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
