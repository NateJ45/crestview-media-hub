<script lang="ts">
	import WeekStrip from '#lib/components/recap/WeekStrip.svelte';
	import RecapView from '#lib/components/recap/RecapView.svelte';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<AdminHeader />
{#key data.date}
	<div class="stack">
		{#if data.week}<WeekStrip week={data.week} />{/if}
		<RecapView
			days={data.days}
			date={data.date}
			recap={data.recap}
			draft={data.draft}
			thanks={data.thanks}
			streamNumbers={data.streamNumbers}
			streamLink={data.streamLink}
			message={form?.message ?? ''}
			ok={!!form && 'ok' in form}
		/>
	</div>
{/key}
