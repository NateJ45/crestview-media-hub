<script lang="ts">
	// Tools and settings (docs/DESIGN.md "Tools and settings"): the one place for everything that is
	// not a service, learning or talk. Teams are tabs when there is more than one (the only team
	// switch in the hub); then the team's rows, for a leader "Leading this team", and once for the
	// whole page the leader pages of no one team and the person's own settings. The blocks flow down
	// balanced columns from 1024px and are one plain list on a phone. Every row is a link to a page that
	// already exists and says where it stands. The server sends only what the person may open
	// (src/lib/tools-page.ts), so nothing here decides who sees what.
	import { page } from '$app/state';
	import { Card, ListRow, PageHeader, Tabs } from '#lib/components/ui/index.js';
	import HomeSection from '#lib/components/home/HomeSection.svelte';
	import { viewParam } from '#lib/view-param.js';
	import { NAV_GROUPS } from '#lib/team.js';
	import { isWorkspaceTeam } from '#lib/team-focus.js';
	import { TOOLS } from '#lib/main-nav.js';
	import type { LeadRow, PageTeam, ToolsPage } from '#lib/tools-page.js';

	type Row = LeadRow;

	let { data }: { data: ToolsPage & { first?: PageTeam } } = $props();

	const ids = $derived(data.views.map((v) => v.team));
	const team = $derived(viewParam(page.url, 'team', ids, data.first ?? ids[0]));
	const view = $derived(data.views.find((v) => v.team === team) ?? data.views[0]);
	const tabs = $derived(data.tabs.map((t) => ({ href: `?team=${t.id}`, label: t.label })));
	// The tab last chosen is kept per person (nav_team, POST /my/nav/team), so this page, and a
	// page that differs by team (the Roster, Gear, Social...), opens on the team they were last in. Nothing is sent for the
	// tab the page opened on.
	// svelte-ignore state_referenced_locally
	let sent = data.first ?? ids[0];
	$effect(() => {
		if (tabs.length < 2 || team === sent) return;
		sent = team;
		void fetch('/my/nav/team', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ team })
		}).catch(() => {});
	});
	const groups = $derived(
		NAV_GROUPS.map((g) => ({ ...g, rows: view.rows.filter((r) => r.group === g.id) })).filter(
			(g) => g.rows.length
		)
	);
	const lists = $derived(
		[
			...groups.map((g) => ({
				id: g.id as string,
				label: g.label as string,
				rows: g.rows as Row[]
			})),
			{ id: 'lead', label: 'Leading this team', rows: view.lead ?? [] },
			{ id: 'hub', label: 'For leaders', rows: data.hub },
			{ id: 'you', label: 'You', rows: data.you }
		].filter((l) => l.rows.length)
	);
</script>

<svelte:head><title>Tools and settings · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col team">
	<!-- One team made in the hub and no tabs: say which team this is (a workspace is named by its tab). -->
	<PageHeader
		title={TOOLS.label}
		sem={null}
		status={!tabs.length && view.team !== 'guest' && !isWorkspaceTeam(view.team)
			? view.label
			: undefined}
	/>
	{#if tabs.length}
		<Tabs items={tabs} current="?team={team}" label="Your teams" stay />
	{/if}

	<div class="grid" data-tour="tools-page">
		{#each lists as l (l.id)}
			<HomeSection title={l.label}>
				<Card pad="flush">
					<ul class="ui-list">
						{#each l.rows as r (r.id)}
							<ListRow title={r.label} facts={[r.value]} href={r.href} metaLines={2}>
								{#snippet leading()}
									<span class="mark" class:on={r.alert} aria-hidden="true"></span>
								{/snippet}
							</ListRow>
						{/each}
					</ul>
				</Card>
			</HomeSection>
		{/each}
	</div>
</div>

<style>
	.team {
		gap: var(--s-4);
	}
	.grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-6) var(--gutter);
		align-items: start;
	}
	/* The dot for something waiting sits in the row's left gutter (as in a mail list), blank when there is nothing
	   to see, so every title lines up and nothing drops to another line at Large text. */
	.mark {
		display: block;
		inline-size: var(--s-2);
		block-size: var(--s-2);
		border-radius: var(--r-pill);
	}
	.mark.on {
		background: var(--acc);
	}
	/* From 1024px the blocks flow down balanced columns, so no column ends early and leaves a gap
	   while its neighbour runs on. A block never splits across two columns. */
	@media (min-width: 1024px) {
		.grid {
			display: block;
			columns: 3 18rem; /* raw-ok: the narrowest a row's name and its state share a line */
			column-gap: var(--gutter);
		}
		.grid :global(.hs) {
			break-inside: avoid;
			margin-bottom: var(--s-6);
		}
	}
</style>
