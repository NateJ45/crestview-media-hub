<script lang="ts">
	// Requests for a team member: ask the Media Team for work and follow each request.
	// The list and the form are the shared MyRequests (also used on /admin/requests).
	import { PageHeader } from '#lib/components/ui/index.js';
	import MyRequests from '#lib/components/requests/MyRequests.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<PageHeader
	title="Requests"
	lede="Ask the Media Team for a graphic, a slide, a video, photos or AV for an event."
/>
<MyRequests mine={data.mine} {form} />
