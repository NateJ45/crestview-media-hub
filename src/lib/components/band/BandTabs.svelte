<script lang="ts">
	// The band's own views in the Worship workspace (docs/DESIGN.md "Band pages"): My Sundays, the
	// leaders' Plan setlists, and Me (availability, away dates, the check-in). The setlists, the band
	// rota and the AV crew are the service page's tabs and Many weeks (slice 12).
	import { page } from '$app/state';
	import { Tabs } from '#lib/components/ui/index.js';
	import { can } from '#lib/capabilities.js';

	const items = $derived([
		{ href: '/worship-team/band', label: 'My Sundays', tour: 'band-tab-sundays' },
		...(can(page.data.myRoles ?? [], 'band.manage')
			? [{ href: '/worship-team/band/sets', label: 'Plan setlists' }]
			: []),
		{ href: '/worship-team/band/me', label: 'Me', tour: 'band-tab-me' }
	]);
</script>

<Tabs {items} current={page.url.pathname} label="Band views" />
