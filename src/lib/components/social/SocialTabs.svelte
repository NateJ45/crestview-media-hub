<script lang="ts">
	// The social desk's views, one row of tabs under the page header (DESIGN.md "One navigation":
	// views of one thing are ui/Tabs, never a second menu). The week board, the format library,
	// the playbook and, for social.manage only, the month look-back.
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import { Tabs } from '#lib/components/ui/index.js';

	let {
		current,
		canManage = false
	}: {
		/** The href of the page showing this row. */
		current: string;
		canManage?: boolean;
	} = $props();

	// A Youth board tab for anyone who can make youth posts, while the switch is on (layout data).
	// A youth-only person (no Main desk) sees only that tab: no Formats, Playbook or Look-back.
	const roles = $derived(page.data.myRoles);
	const youth = $derived(page.data.youthOn === true && can(roles, 'social.youth.make'));
	const main = $derived(can(roles, 'social.read'));
	const items = $derived([
		...(main ? [{ href: '/my/social', label: 'Week board', sem: 'social' }] : []),
		...(youth
			? [{ href: '/my/social?account=youth', label: 'Youth board', sem: 'social-youth' }]
			: []),
		...(main
			? [
					{ href: '/my/social/formats', label: 'Formats', sem: 'social-formats' },
					...(can(roles, 'reviews.read')
						? [{ href: '/my/social/reviews', label: 'Reviews', sem: 'social-reviews' }]
						: []),
					{ href: '/my/social/playbook', label: 'Playbook', sem: 'social-playbook' }
				]
			: []),
		...(main && canManage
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
