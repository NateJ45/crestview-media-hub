<script lang="ts">
	// For you: the full inbox (src/lib/components/notices/Inbox.svelte). Opening the page marks
	// nothing; opening an item, a row's "Mark as read" or "Mark all read" does. The header's
	// extras sit behind its one "More" (DESIGN.md "Phone page header").
	import { invalidateAll } from '$app/navigation';
	import { postQuietly } from '#lib/components/notices/send.js';
	import { toast } from '#lib/toast.svelte.js';
	import { NETWORK_WORDS, ROLLBACK_WORDS } from '#lib/forms/enhance.js';
	import Inbox from '#lib/components/notices/Inbox.svelte';
	import { PageHeader, type MenuItem } from '#lib/components/ui/index.js';
	import { can } from '#lib/capabilities.js';
	import { page } from '$app/state';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	// "Mark all read" shows at once (DESIGN.md "Saves that show at once"): every row loses its
	// New before the hub answers, and gets it back with an error toast if the hub refuses.
	let allRead = $state(false);
	const items = $derived(
		allRead ? data.items.map((i) => (i.unread ? { ...i, unread: false } : i)) : data.items
	);
	const unread = $derived(allRead ? 0 : data.unread);
	async function readAll() {
		allRead = true;
		const r = await postQuietly('/my/for-you?/readAll', {}).catch(() => null);
		if (r?.type === 'success') toast.show({ message: 'All marked read.', tone: 'ok' });
		else toast.show({ message: r ? ROLLBACK_WORDS : NETWORK_WORDS, tone: 'error' });
		await invalidateAll();
		allRead = false;
	}
	const menu = $derived<MenuItem[]>([
		...(unread ? [{ label: 'Mark all read', icon: 'check' as const, onselect: readAll }] : []),
		...(can(page.data.myRoles, 'team.enter')
			? [
					{
						label: 'Notification settings',
						icon: 'wrench' as const,
						href: '/my/settings#notifications'
					}
				]
			: [])
	]);
	const waiting = $derived(items.filter((i) => i.priority === 'answer').length);
	const status = $derived(
		waiting || unread
			? `${waiting} ${waiting === 1 ? 'needs' : 'need'} an answer, ${unread} not read yet.`
			: 'Nothing waiting, nothing unread.'
	);
</script>

<svelte:head><title>For you · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="For you"
		lede="Everything that needs you or has changed."
		{status}
		menu={menu.length ? menu : undefined}
	/>

	<Inbox {items} coming={data.coming} today={data.today} />
</div>
