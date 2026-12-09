<script lang="ts">
	// The Schedule check (step A3, docs/REFERENCE.md "AV rota in the hub"): the rota Sheet and the
	// hub's AV tables, place by place. Read only.
	import AvOverlap from '#lib/components/admin/AvOverlap.svelte';
	import AvDiffList from '#lib/components/admin/AvDiffList.svelte';
	import Housekeeping from '#lib/components/admin/Housekeeping.svelte';
	import { Card, Skeleton } from '#lib/components/ui/index.js';
	import { overlapFigure } from '#lib/av-check-words.js';
	import AdminHeader from '../AdminHeader.svelte';
	import { fmtAgo, fmtDay, fmtStamp } from '../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const now = Date.now();
</script>

<AdminHeader status={overlapFigure(data.overlap, now)} />

<div class="dash">
	<AvOverlap
		overlap={data.overlap}
		stamp={fmtStamp}
		ago={(iso) => fmtAgo(iso, now)}
		{now}
		link={false}
		class="s-12"
	/>
	<Housekeeping plan={data.plan} runs={data.runs} hub={data.hub} day={fmtDay} />
	{#await data.check}
		<Card class="s-12" title="Reading the Sheet now" sem="av-diffs">
			<Skeleton lines={3} />
		</Card>
	{:then check}
		{#if check.retired}
			<Card class="s-12" title="The Sheet is retired" sem="av-diffs">
				<p>The hub keeps the rota and no longer reads the Sheet, so there is nothing to compare.</p>
			</Card>
		{:else if !check.ok}
			<Card class="s-12" title="The Sheet could not be read just now" sem="av-diffs">
				<p>The card above is from the last check. Try again in a few minutes.</p>
			</Card>
		{:else if check.diffs.length === 0}
			<Card class="s-12" title="Nothing differs right now" sem="av-diffs">
				<p>
					Read from the Sheet just now: every Sunday, Standby, Learning, the Roster, Training, Setup
					and the special services match the hub's copy.
				</p>
			</Card>
		{:else}
			<AvDiffList diffs={check.diffs} day={fmtDay} />
		{/if}
	{/await}
</div>
