<script lang="ts">
	// The Team page (docs/REFERENCE.md "Team page", docs/DESIGN.md "Team page"): the one place for
	// everything about a person's teams that is not a date and not learning. Teams are tabs when
	// there is more than one (the only team switch left in the hub); then, from 1024px, three
	// columns as the sketch: news, the team's rows, and for a leader "Leading this team". On a phone
	// the same blocks are one plain list under grey caps labels. Every row is a link to a page that
	// already exists and says where it stands. The server sends only what the person may open
	// (src/lib/team-page.ts), so nothing here decides who sees what.
	import { page } from '$app/state';
	import { Card, ListRow, PageHeader, Tabs } from '#lib/components/ui/index.js';
	import HomeSection from '#lib/components/home/HomeSection.svelte';
	import { frameValue } from '#lib/frame-stream.svelte.js';
	import { viewParam } from '#lib/view-param.js';
	import { NAV_GROUPS, shortDate } from '#lib/team.js';
	import { isWorkspaceTeam } from '#lib/team-focus.js';
	import type { PageTeam, TeamPage } from '#lib/team-page.js';

	let { data }: { data: TeamPage & { first?: PageTeam } } = $props();

	const ids = $derived(data.views.map((v) => v.team));
	const team = $derived(viewParam(page.url, 'team', ids, data.first ?? ids[0]));
	const view = $derived(data.views.find((v) => v.team === team) ?? data.views[0]);
	const tabs = $derived(data.tabs.map((t) => ({ href: `?team=${t.id}`, label: t.label })));
	// The tab last chosen is kept per person (nav_team, POST /my/nav/team), so a page that differs by
	// team (the Roster, Gear, Social...) opens on the team they were last in. Nothing is sent for the
	// tab the page opened on.
	// svelte-ignore state_referenced_locally
	let sent = data.first ?? ids[0];
	$effect(() => {
		if (tabs.length < 2 || team === sent) return;
		sent = team;
		// A team made in the hub has no workspace to remember: the address keeps its tab.
		if (!isWorkspaceTeam(team)) return;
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
	// Chat keeps the one unread number the hub allows (a dot everywhere else).
	const unread = $derived(Number(frameValue<number>(page.data, 'chatUnread') ?? 0));
	// News is one block, once: the first column from 1024px, the first block on a phone. There is no
	// second News row in Talk (calmer hub step 6). "All news" is the block's own link.
	const showNews = $derived(!!view.newsHref);
	const hasLead = $derived(!!view.lead && view.lead.length > 0);
	const columns = $derived((showNews ? 1 : 0) + 1 + (hasLead ? 1 : 0));
	// Chat's unread number is the one number the hub shows; the newest line sits beside it.
	const factsOf = (r: { badge?: 'chat'; value: string; line?: string }) =>
		r.badge === 'chat' ? [unread ? `${unread} unread` : '', r.line] : [r.value];
	const dayOf = (iso: string) => shortDate(iso.slice(0, 10));
</script>

<svelte:head><title>Team · Crestview Media &amp; Worship</title></svelte:head>

{#snippet mark(on: boolean)}
	<span class="mark" class:on aria-hidden="true"></span>
{/snippet}

<div class="page-wrap page-col team">
	<!-- One team made in the hub and no tabs: say which team this is (a workspace is named by its tab). -->
	<PageHeader
		title="Team"
		sem={null}
		status={!tabs.length && view.team !== 'guest' && !isWorkspaceTeam(view.team)
			? view.label
			: undefined}
	/>
	{#if tabs.length}
		<Tabs items={tabs} current="?team={team}" label="Your teams" stay />
	{/if}

	<div class="grid" style:--cols={columns === 1 ? 2 : columns} data-tour="team-page">
		{#if showNews && view.newsHref}
			<div class="col">
				<HomeSection title="News" link={{ href: view.newsHref, label: 'All news' }}>
					<Card pad="flush">
						<ul class="ui-list">
							{#each view.news as n (n.slug)}
								<ListRow
									title={n.title}
									meta="{n.by} · {dayOf(n.publishedAt)}{n.unread ? ' · New' : ''}"
									href={n.href}
									metaLines={1}
								>
									{#snippet leading()}{@render mark(n.unread)}{/snippet}
								</ListRow>
							{:else}
								<ListRow title="Nothing new" href={view.newsHref} size="dense">
									{#snippet leading()}{@render mark(false)}{/snippet}
								</ListRow>
							{/each}
						</ul>
					</Card>
				</HomeSection>
			</div>
		{/if}

		<div class="col groups">
			{#each groups as g (g.id)}
				<HomeSection title={g.label}>
					<Card pad="flush">
						<ul class="ui-list">
							{#each g.rows as r (r.id)}
								<ListRow title={r.label} facts={factsOf(r)} href={r.href} metaLines={2}>
									{#snippet leading()}{@render mark(
											r.alert || (r.badge === 'chat' && unread > 0)
										)}{/snippet}
								</ListRow>
							{/each}
						</ul>
					</Card>
				</HomeSection>
			{:else}
				<p class="calm">
					Nothing here yet for this team. When something opens up for you, it shows here.
				</p>
			{/each}
		</div>

		{#if hasLead && view.lead}
			<div class="col">
				<HomeSection title="Leading this team">
					<Card pad="flush">
						<ul class="ui-list">
							{#each view.lead as r (r.id)}
								<ListRow title={r.label} facts={[r.value]} href={r.href} metaLines={2}>
									{#snippet leading()}{@render mark(r.alert)}{/snippet}
								</ListRow>
							{/each}
						</ul>
					</Card>
				</HomeSection>
			</div>
		{/if}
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
	.col {
		display: flex;
		flex-direction: column;
		gap: var(--s-6);
		min-width: 0;
	}
	.calm {
		margin: 0;
		padding-inline: var(--s-1);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	/* The unread dot sits in the row's left gutter (as in a mail list), blank when there is nothing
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
	/* From 1024px the blocks flow down balanced columns (News, then each group, then "Leading this
	   team"), so no column ends early and leaves a gap while its neighbour runs on. A block never
	   splits across two columns. */
	@media (min-width: 1024px) {
		.grid {
			display: block;
			column-count: var(--cols);
			column-gap: var(--gutter);
		}
		.col {
			display: contents;
		}
		.grid :global(.hs) {
			break-inside: avoid;
			margin-bottom: var(--s-6);
		}
		.calm {
			column-span: all;
		}
	}
</style>
