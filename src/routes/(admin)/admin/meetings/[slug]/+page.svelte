<script lang="ts">
	// One meeting's editor: notices/MeetingEditor.
	import MeetingEditor from '#lib/components/notices/MeetingEditor.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<MeetingEditor {data} {form} />
