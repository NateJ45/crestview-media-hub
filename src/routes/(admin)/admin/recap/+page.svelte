<script lang="ts">
	import RecapView from '#lib/components/recap/RecapView.svelte';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<AdminHeader />
{#key data.date}
	<div class="stack">
		<RecapView
			days={data.days}
			date={data.date}
			recap={data.recap}
			draft={data.draft}
			thanks={data.thanks}
			message={form?.message ?? ''}
			ok={!!form && 'ok' in form}
		/>
	</div>
{/key}
