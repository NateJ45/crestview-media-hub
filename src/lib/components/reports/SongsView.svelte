<script lang="ts">
	// The Song log as a part of Reports: the log, the edit sheet, archive and bring back, and the
	// CCLI file (SongLog), with the Show menu under its title like the other parts.
	import SongLog from '#lib/components/admin/SongLog.svelte';
	import ShowMenu from './ShowMenu.svelte';
	import type { ReportsNav, SongsData } from './types.js';

	let {
		songs,
		nav,
		form
	}: { songs: SongsData; nav: ReportsNav; form?: { message?: unknown } | null } = $props();
</script>

<SongLog
	heading={nav.shows.length > 1 ? 'Reports' : 'Song log'}
	today={songs.today}
	from={songs.from}
	to={songs.to}
	songs={songs.songs}
	archived={songs.archived}
	report={songs.report}
	uses={songs.uses}
	suggestions={songs.suggestions}
	message={form && 'message' in form && form.message ? String(form.message) : null}
	lead={nav.shows.length > 1 ? menu : undefined}
/>

{#snippet menu()}
	<ShowMenu show="songs" shows={nav.shows} />
{/snippet}
