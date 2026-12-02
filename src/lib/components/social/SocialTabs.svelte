<script lang="ts">
	// The social desk's views, one row of tabs under the page header (DESIGN.md "One navigation":
	// views of one thing are ui/Tabs, never a second menu). The week board, the format library,
	// the playbook and, for social.manage only, the month look-back.
	import { Tabs } from '#lib/components/ui/index.js';

	let {
		current,
		canManage = false
	}: {
		/** The href of the page showing this row. */
		current: string;
		canManage?: boolean;
	} = $props();

	const items = $derived([
		{ href: '/my/social', label: 'Week board', sem: 'social' },
		{ href: '/my/social/formats', label: 'Formats', sem: 'social-formats' },
		{ href: '/my/social/playbook', label: 'Playbook', sem: 'social-playbook' },
		...(canManage
			? [{ href: '/my/social/look-back', label: 'Look-back', sem: 'social-lookback' }]
			: [])
	]);
</script>

<div class="views">
	<Tabs {items} {current} label="Social desk views" />
</div>

<style>
	.views {
		margin-bottom: var(--s-3);
	}
</style>
