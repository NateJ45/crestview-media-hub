<script lang="ts">
	// The band's own views in the Worship workspace (docs/DESIGN.md "Band pages"): My Sundays, the
	// band rota, the AV crew, and Me (availability, away dates, the check-in). One strip, four views.
	import { page } from '$app/state';
	import { Tabs } from '#lib/components/ui/index.js';
	import { can } from '#lib/capabilities.js';

	// Setlists is the one page per Sunday for everyone (flow audit 8); band leaders also get the
	// list page as Plan setlists (its own "Edit setlists" button opens the editing).
	const items = $derived([
		{ href: '/worship-team/band', label: 'My Sundays', tour: 'band-tab-sundays' },
		{ href: '/worship-team/band/practice', label: 'Setlists' },
		{ href: '/worship-team/band/rota', label: 'Band rota', tour: 'band-tab-rota' },
		...(can(page.data.myRoles ?? [], 'band.manage')
			? [{ href: '/worship-team/band/sets', label: 'Plan setlists' }]
			: []),
		{ href: '/worship-team/band/crew', label: 'AV crew' },
		{ href: '/worship-team/band/me', label: 'Me', tour: 'band-tab-me' }
	]);
</script>

<Tabs {items} current={page.url.pathname} label="Band views" />
