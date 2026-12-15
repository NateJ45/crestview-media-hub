<script lang="ts">
	// Today on the Creative Leaders desk (docs/DESIGN.md "Leaders desks"): one lead, Needs you,
	// with the Creative rows only (Photo and Video cover, "can't make it", swaps and sign-offs,
	// shoots, clips, enquiries that picked Photo or Video) and the hub-wide ones. Its Schedule,
	// People, Enquiries and Rota health are the desk's other tabs (step 2).
	import { onMount } from 'svelte';
	import { invalidate } from '$app/navigation';
	import { dashBuild } from '#lib/dash-build.js';
	import NeedsYou from '#lib/components/admin/NeedsYou.svelte';
	import { mergeDesks } from '#lib/team-queue.js';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	dashBuild();
	const now = Date.now();
	// Someone who leads two or more teams: every desk's rows, each once (team-queue.ts).
	const allTeams = $derived(
		data.others.length
			? mergeDesks('creative', [{ team: 'creative', items: data.items }, ...data.others])
			: null
	);
	// Like the AV Today: ask again every five minutes while the page is open.
	onMount(() => {
		const again = setInterval(() => void invalidate('rota:data'), 5 * 60_000);
		return () => clearInterval(again);
	});
</script>

<!-- "Post a shoot" is the desk's one page action (flow audit package 7): it opens the shoot
     board's own form, so the shoot is posted where it is run. -->
<AdminHeader
	title="Leaders, Creative"
	phoneLede={false}
	primary={data.canPostShoot
		? { label: 'Post a shoot', icon: 'plus', href: '/admin/shoots?new=1' }
		: undefined}
/>

<div class="dash today">
	<NeedsYou
		class="s-12"
		items={data.items}
		{allTeams}
		here="creative"
		cover={data.cover}
		coverHref={data.coverHref}
		enquiries={data.enquiries}
		weeks={data.weeks}
		swaps={data.swaps}
		canEdit={data.canEdit}
		canApprove={data.canApprove}
		inTurn={data.inTurn}
		snoozes={data.snoozes}
		today={data.today}
		{now}
	/>
</div>
