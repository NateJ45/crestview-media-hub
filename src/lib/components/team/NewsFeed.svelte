<script lang="ts">
	// The Team news list (DESIGN.md "Team news page"): one row of filters (view pills, search,
	// sort) in ONE ui/FilterBar, one wide lead card, then grids of cards under date headings.
	// The view, search and sort live in the address (?view=, ?q=, ?sort=) and are read HERE with
	// viewParam, never in the load, so a click never asks the server. The search box writes the
	// address with replaceState. A row is one link to the post page. Old /my/news#<slug> links
	// jump to the post. Nothing here writes; opening the page or a post clears "New" on the server.
	import { onMount, untrack } from 'svelte';
	import { afterNavigate, goto, replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { Badge, Chip, ChipRow, EmptyState, FilterBar } from '#lib/components/ui/index.js';
	import NewsThumb from '#lib/components/team/NewsThumb.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { listFlip } from '#lib/motion.js';
	import { viewParam } from '#lib/view-param.js';
	import {
		NEWS_SORTS,
		NEWS_VIEWS,
		audienceShort,
		audienceTone,
		filterNews,
		groupByDate,
		newsTeamLabel,
		pinnedOf,
		sortByDate,
		teamsWithPosts,
		type NewsRowData,
		type NewsSort,
		type NewsTeamKey,
		type NewsView
	} from '#lib/news-view.js';
	import type { Audience } from '#lib/announcements.js';

	type Row = NewsRowData & {
		by: string;
		unread: boolean;
		excerpt: string;
		cover: { src: string; alt: string } | null;
		minutes?: string;
		audience: Audience;
	};
	// base: where the posts live (/my/news for the AV and Creative teams, /worship-team/news for
	// worship). One design for every team; only the address differs.
	let {
		items,
		today,
		showMine,
		base = '/my/news',
		myTeams = []
	}: {
		items: Row[];
		today: string;
		showMine: boolean;
		base?: string;
		/** The reader's own teams: their chips show even before that team has a post. */
		myTeams?: NewsTeamKey[];
	} = $props();

	const sort = $derived(viewParam(page.url, 'sort', NEWS_SORTS, 'new') as NewsSort);
	const teams = $derived(teamsWithPosts(items, myTeams));
	const view = $derived(viewParam(page.url, 'view', [...NEWS_VIEWS, ...teams], 'all') as NewsView);

	// The search box: typed words go to the address (replace, no history entry, no request), and a
	// real move (a pill, Clear, Back) brings them back from it. Read from the real address: after Back,
	// page.url is the list as it was opened, without the words typed since.
	const wordsInAddress = () =>
		new URLSearchParams(typeof location === 'undefined' ? page.url.search : location.search).get(
			'q'
		) ?? '';
	let q = $state(wordsInAddress());
	let ready = $state(false);
	const queryFor = (next: { view?: NewsView; sort?: NewsSort }) => {
		const p = new URLSearchParams();
		const v = next.view ?? view;
		const s = next.sort ?? sort;
		if (v !== 'all') p.set('view', v);
		if (s !== 'new') p.set('sort', s);
		if (q.trim()) p.set('q', q.trim());
		const t = p.toString();
		return t ? `?${t}` : '';
	};
	const hrefFor = (next: { view?: NewsView; sort?: NewsSort }) =>
		queryFor(next) || page.url.pathname;
	// replaceState is shallow: the address bar changes, page.url does not, and page.state becomes a new
	// object. So compare with the real address and read `page` untracked: watching it made this effect
	// run itself without end, and one typed letter froze the page (2027-01-01).
	$effect(() => {
		const to = queryFor({});
		if (!ready) return;
		untrack(() => {
			if (to !== location.search) replaceState(to || page.url.pathname, page.state);
		});
	});
	afterNavigate(() => {
		q = wordsInAddress();
	});
	onMount(() => {
		ready = true;
		// An old link, /my/news#<slug>, lands on the post itself.
		const slug = decodeURIComponent(location.hash.slice(1));
		if (slug && items.some((n) => n.slug === slug)) goto(`${base}/${slug}`, { replaceState: true });
	});

	const shown = $derived(filterNews(items, view, q));
	const featured = $derived(pinnedOf(shown));
	// The lead: the newest pinned post, else (newest first only) the newest post. It is drawn
	// once, wide, and left out of the grids below.
	const top = $derived(featured[0] ?? (sort === 'new' ? sortByDate(shown, 'new')[0] : undefined));
	const pinnedRest = $derived(featured.filter((n) => n !== top));
	const groups = $derived(
		groupByDate(
			shown.filter((n) => !n.pinned && n !== top),
			today,
			sort
		)
	);
	const inForce = $derived(view !== 'all' || q.trim() !== '');

	const fmt = (iso: string) =>
		new Date(iso).toLocaleDateString('en-US', {
			weekday: 'short',
			month: 'short',
			day: 'numeric',
			timeZone: 'America/New_York'
		});
	const count = $derived(`${shown.length} ${shown.length === 1 ? 'post' : 'posts'}`);
	// A real move, not replaceState: the view and the sort are read from page.url.
	const clear = () => goto(page.url.pathname, { replace: true, reset: false });
</script>

{#snippet lead()}
	<ChipRow label="Show posts for" kind="views">
		<Chip label="All" href={hrefFor({ view: 'all' })} selected={view === 'all'} replace />
		{#if showMine}
			<Chip label="For me" href={hrefFor({ view: 'me' })} selected={view === 'me'} replace />
		{/if}
		{#each teams as t (t)}
			<Chip label={newsTeamLabel(t)} href={hrefFor({ view: t })} selected={view === t} replace />
		{/each}
	</ChipRow>
{/snippet}

{#snippet meta(n: Row)}
	<span class="when"><time datetime={n.publishedAt}>{fmt(n.publishedAt)}</time></span>
	<Badge tone={audienceTone(n.audience)}>{audienceShort(n.audience)}</Badge>
	{#if n.unread}<Badge tone="info" dot>New</Badge>{/if}
{/snippet}

{#snippet card(n: Row)}
	<a class="card" href="{base}/{n.slug}" data-sveltekit-preload-data="off">
		<NewsThumb cover={n.cover} audience={n.audience} minutes={n.minutes} feature />
		<span class="body">
			<span class="facts">{@render meta(n)}</span>
			<span class="t">{n.title}</span>
			{#if n.excerpt}<span class="ex">{n.excerpt}</span>{/if}
		</span>
	</a>
{/snippet}

<div class="news">
	<FilterBar
		label="Filter, search and sort the news"
		{lead}
		bind:q
		searchLabel="Search team news"
		placeholder="Search news"
		filters={[
			{
				key: 'sort',
				label: 'Sort',
				any: 'Newest first',
				value: sort === 'old' ? 'old' : '',
				anyHref: hrefFor({ sort: 'new' }),
				options: [{ value: 'old', label: 'Oldest first', href: hrefFor({ sort: 'old' }) }]
			}
		]}
		{count}
		clearHref={inForce ? page.url.pathname : undefined}
		onclear={clear}
	/>

	{#if !items.length}
		<EmptyState title="No team news yet" icon="mail">
			<p>When a leader posts an update, you will find it here and on My Schedule.</p>
		</EmptyState>
	{:else if !shown.length}
		<EmptyState title={q.trim() ? 'Nothing matches that search' : 'Nothing here yet'} icon="mail">
			<p>
				{q.trim()
					? 'Try fewer words, or look under All.'
					: view === 'me'
						? 'No posts name your jobs or services right now. Everyone-posts are under All.'
						: 'Nothing has been posted for this team yet.'}
			</p>
		</EmptyState>
	{:else}
		{#if top}
			<a class="lead" href="{base}/{top.slug}" data-sveltekit-preload-data="off">
				<NewsThumb cover={top.cover} audience={top.audience} minutes={top.minutes} feature />
				<span class="body">
					<span class="facts">
						{#if top.pinned}
							<span class="pin"><Icon name="pushpin" size={14} stroke={2.2} />Pinned</span>
						{/if}
						{@render meta(top)}
					</span>
					<span class="t big">{top.title}</span>
					{#if top.excerpt}<span class="ex long">{top.excerpt}</span>{/if}
					{#if top.by}<span class="by">From {top.by}</span>{/if}
				</span>
			</a>
		{/if}

		{#if pinnedRest.length}
			<section class="group" aria-labelledby="g-pinned">
				<h2 class="gh" id="g-pinned">Pinned<span class="gc">{pinnedRest.length}</span></h2>
				<ul class="grid">
					{#each pinnedRest as n (n.slug)}
						<li>{@render card(n)}</li>
					{/each}
				</ul>
			</section>
		{/if}

		{#each groups as g (g.label)}
			<section class="group" aria-labelledby="g-{g.label.replace(/\W+/g, '-')}" animate:listFlip>
				<h2 class="gh" id="g-{g.label.replace(/\W+/g, '-')}">
					{g.label}<span class="gc">{g.items.length}</span>
				</h2>
				<ul class="grid">
					{#each g.items as n (n.slug)}
						<li>{@render card(n)}</li>
					{/each}
				</ul>
			</section>
		{/each}
	{/if}
</div>

<style>
	/* Uses the page's width (DESIGN.md "Team news page"): one wide lead, then a grid of cards with
	   pictures big enough to read. */
	.news {
		display: grid;
		gap: var(--s-6);
	}
	.lead,
	.card {
		display: flex;
		flex-direction: column;
		height: 100%;
		overflow: hidden;
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--ring);
		color: inherit;
		text-decoration: none;
		transition: box-shadow var(--dur-2) var(--ease-out);
	}
	.lead:hover,
	.card:hover {
		box-shadow: var(--ring-acc);
	}
	.lead:focus-visible,
	.card:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.body {
		display: grid;
		align-content: start;
		gap: var(--s-2);
		min-width: 0;
		padding: var(--s-3) var(--card-pad) var(--s-4);
	}
	@media (min-width: 1024px) {
		.lead {
			display: grid;
			grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
		}
		/* The picture fills the card's whole height beside the text, never a strip short of it. */
		.lead :global(.thumb.feature) {
			aspect-ratio: auto;
			height: 100%;
			min-height: calc(var(--s-16) * 4);
		}
		.lead :global(.thumb.feature img) {
			position: absolute;
			inset: 0;
		}
		.lead :global(.thumb.feature) {
			position: relative;
		}
		.lead .body {
			align-content: center;
			gap: var(--s-3);
			padding: var(--s-6);
		}
	}
	.facts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.when {
		color: var(--ink2);
		font-weight: var(--w-semi);
	}
	.pin {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.t {
		color: var(--ink);
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-snug);
		overflow-wrap: anywhere;
	}
	.t.big {
		font-size: var(--t-xl);
	}
	.ex {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		overflow: hidden;
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		overflow-wrap: anywhere;
	}
	.ex.long {
		-webkit-line-clamp: 5;
		line-clamp: 5;
		font-size: var(--t-base);
	}
	.by {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.group {
		display: grid;
		gap: var(--s-3);
	}
	.gh {
		display: flex;
		align-items: baseline;
		gap: var(--s-2);
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	.gc {
		color: var(--ink3);
		font-size: var(--t-xs);
		font-weight: var(--w-medium);
	}
	.grid {
		display: grid;
		gap: var(--gutter);
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
