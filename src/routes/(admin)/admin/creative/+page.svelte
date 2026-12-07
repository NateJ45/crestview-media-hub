<script lang="ts">
	// Today on the Creative Leaders desk (docs/DESIGN.md "Leaders desks"): one lead, Needs you,
	// with the Creative rows only (shoots, clips, enquiries that picked Photo or Video) and the
	// hub-wide ones. The fuller Creative desk (schedule, rota, sign-offs) comes in step 2 of
	// docs/CREATIVE-SPLIT-PLAN.md.
	import { onMount } from 'svelte';
	import { invalidate } from '$app/navigation';
	import { dashBuild } from '#lib/dash-build.js';
	import NeedsYou from '#lib/components/admin/NeedsYou.svelte';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	dashBuild();
	const now = Date.now();
	// Like the AV Today: ask again every five minutes while the page is open.
	onMount(() => {
		const again = setInterval(() => void invalidate('rota:data'), 5 * 60_000);
		return () => clearInterval(again);
	});
</script>

<AdminHeader title="Leaders, Creative" phoneLede={false} />

<div class="dash today">
	<NeedsYou class="s-12" items={data.items} enquiries={data.enquiries} {now} />
</div>
