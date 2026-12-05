<script lang="ts">
	import SongLog from '#lib/components/admin/SongLog.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<SongLog
	today={data.today}
	from={data.from}
	to={data.to}
	songs={data.songs}
	archived={data.archived}
	report={data.report}
	uses={data.uses}
	suggestions={data.suggestions}
	message={form && 'message' in form ? String(form.message) : null}
/>
