<script lang="ts">
	// For you: the full inbox (src/lib/components/notices/Inbox.svelte). Opening the page marks
	// nothing; opening an item or "Mark all read" does.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import Inbox from '#lib/components/notices/Inbox.svelte';
	import { Button, PageHeader } from '#lib/components/ui/index.js';
	import { can } from '#lib/capabilities.js';
	import { page } from '$app/state';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let busy = $state(false);
	const waiting = $derived(data.items.filter((i) => i.priority === 'answer').length);
	const status = $derived(
		waiting || data.unread
			? `${waiting} ${waiting === 1 ? 'needs' : 'need'} an answer, ${data.unread} not read yet.`
			: 'Nothing waiting, nothing unread.'
	);
</script>

<svelte:head><title>For you · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader title="For you" lede="Everything that needs you or has changed." {status}>
		{#snippet actions()}
			{#if data.unread}
				<form method="POST" action="?/readAll" use:busyEnhance={{ busy: (b) => (busy = b) }}>
					<Button type="submit" variant="secondary" icon="check" {busy}>Mark all read</Button>
				</form>
			{/if}
			{#if can(page.data.myRoles, 'team.enter')}
				<Button href="/my/settings#notifications" variant="quiet" icon="wrench">Settings</Button>
			{/if}
		{/snippet}
	</PageHeader>

	<Inbox items={data.items} coming={data.coming} today={data.today} />
</div>
