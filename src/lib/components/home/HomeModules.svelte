<script lang="ts">
	// The home base (docs/TEAMS-PLAN.md "Home base", DESIGN.md "Home modules"): one headed Card
	// per module on the 12-column `.dash` grid, in the order `modulesFor` gives. Desktop: the
	// greeting and the next Sunday side by side, then the rest; phone: one column in that
	// order. The cards that need page state (the next Sunday and what to do, the welcome
	// panel, "Get set up") arrive as snippets, so this stays a drawing of plain module views.
	// A later module (resume, note, invite, Sunday mode) adds a `{:else if}` block below.
	import type { Snippet } from 'svelte';
	import { onMount } from 'svelte';
	import { Card, ListRow, StatTile } from '#lib/components/ui/index.js';
	import { helloFor, type HomeModule } from '#lib/home/index.js';
	import { shortDate } from '#lib/team.js';

	let {
		modules,
		ticket,
		needs,
		later,
		welcome,
		setUp
	}: {
		modules: HomeModule[];
		/** Module 2, part one: the lead ticket (or the calm empty card). */
		ticket: Snippet<[{ empty: boolean }]>;
		/** Module 2, part two: cover asks and open jobs, under the greeting. */
		needs: Snippet;
		/** Module 2, part three: the later Sundays, notes and the path row. */
		later: Snippet;
		/** The newcomer welcome panel, under the greeting while someone is new. */
		welcome: Snippet;
		/** "Get set up" or the phone hint. */
		setUp: Snippet<[card: 'card' | 'install']>;
	} = $props();

	// The hello follows the clock on this device, as My Sundays did.
	let hello = $state<string | null>(null);
	onMount(() => {
		hello = helloFor(new Date());
	});

	// "New since your last visit" moves forward when someone leaves home (a POST, once), never
	// on a GET a prefetch could fire. Quiet = that visit had nothing new.
	const quiet = $derived(
		(() => {
			const m = modules.find((x) => x.id === 'new-since');
			return !m || (m.view.kind === 'new-since' && m.view.caughtUp);
		})()
	);
	onMount(() => {
		let sent = false;
		const leave = () => {
			if (sent) return;
			sent = true;
			fetch('/my/home/mark', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ quiet }),
				keepalive: true
			}).catch(() => {});
		};
		const onHide = () => document.visibilityState === 'hidden' && leave();
		document.addEventListener('visibilitychange', onHide);
		window.addEventListener('pagehide', leave);
		return () => {
			document.removeEventListener('visibilitychange', onHide);
			window.removeEventListener('pagehide', leave);
			leave();
		};
	});

	const hasNext = $derived(modules.some((x) => x.id === 'next'));
	const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
	const spotsWords = (n: number) =>
		n > 0 ? `${n} ${n === 1 ? 'spot' : 'spots'} open` : 'Spots filled';
</script>

<div class="dash home" data-tour="home">
	{#each modules as m (m.id)}
		{@const v = m.view}
		{#if v.kind === 'greeting'}
			<div class="dash-col greet m-12 {hasNext ? 's-5' : 's-12'}" data-tour="home-greeting">
				<Card elevation="flat" pad="lg" label="Welcome">
					<h1 class="hello">
						{v.welcome ? 'Welcome' : (hello ?? v.hello)}{v.name ? `, ${v.name}` : ''}
					</h1>
					<p class="line">{v.line}</p>
				</Card>
				{#if v.welcome}{@render welcome()}{/if}
				{#if hasNext}{@render needs()}{/if}
			</div>
		{:else if v.kind === 'next'}
			<div class="dash-col m-12 s-7">{@render ticket({ empty: v.empty })}</div>
			<div class="dash-col later m-12 s-7">{@render later()}</div>
		{:else if v.kind === 'new-since'}
			<Card
				class="m-6 s-5"
				sem="news"
				title="New since your last visit"
				pad={v.caughtUp ? 'line' : 'flush'}
				tour="home-new-since"
			>
				{#if v.caughtUp}
					<p class="quiet">All caught up.</p>
				{:else}
					<ul class="ui-list">
						{#each v.items as it (it.kind + it.href + it.text)}
							<ListRow sem={it.sem} title={it.text} href={it.href} />
						{/each}
					</ul>
				{/if}
			</Card>
		{:else if v.kind === 'team-week'}
			<Card class="m-12 s-8" sem="recap" title="Your team this week" pad="md" tour="home-team-week">
				<div class="weeks">
					{#each v.blocks as b (b.type)}
						{#if b.type === 'recap'}
							<section aria-label="Last Sunday">
								<h3 class="sub">Last Sunday</h3>
								<p class="body">
									{b.served === 1 ? '1 person' : `${b.served} people`} served on {shortDate(
										b.date
									)}.
									{#if b.own}<a href="/my/recap/{b.date}">See your part</a>{/if}
								</p>
							</section>
						{:else if b.type === 'welcomed'}
							<section aria-label="New to the team">
								<h3 class="sub">New to the team</h3>
								<p class="body">Welcome, {b.names.join(', ')}.</p>
							</section>
						{:else if b.type === 'posts'}
							<section aria-label="Posts that went out">
								<h3 class="sub">Went out this week</h3>
								<ul class="tiles">
									{#each b.posts as p (p.id)}
										<li class="tile-post">
											{#if p.picture}
												<img src={p.picture.src} alt={p.picture.alt} loading="lazy" />
											{/if}
											<span>{p.title}</span>
										</li>
									{/each}
								</ul>
							</section>
						{:else if b.type === 'photos'}
							<section aria-label="Pictures cleared for public use">
								<h3 class="sub">Cleared for public use</h3>
								<ul class="tiles photos">
									{#each b.photos as ph (ph.id)}
										<li><img src={ph.src} alt={ph.alt} loading="lazy" /></li>
									{/each}
								</ul>
							</section>
						{:else if b.type === 'shoots'}
							<section aria-label="Shoots coming up">
								<h3 class="sub">Shoots coming up</h3>
								<ul class="ui-list flat">
									{#each b.shoots as s (s.id)}
										<ListRow
											sem="shoots"
											title={s.title}
											meta="{shortDate(s.date)}, {spotsWords(s.spots)}"
											href="/my/shoots"
										/>
									{/each}
								</ul>
							</section>
						{/if}
					{/each}
				</div>
			</Card>
		{:else if v.kind === 'together'}
			<Card class="m-12 s-12" sem="year" title="This month, together" pad="md">
				<div class="grid-stats">
					{#each v.tiles as t (t.label)}
						<StatTile label={cap(t.word)} value={t.value} />
					{/each}
				</div>
			</Card>
		{:else if v.kind === 'help'}
			<Card class="m-6 s-4" sem="fixes" title="Something's wrong?" pad="flush">
				<ul class="ui-list">
					<ListRow
						sem="act-report"
						title="Get help now"
						meta={v.cards > 0
							? `${v.cards} quick ${v.cards === 1 ? 'card' : 'cards'}, the guides and the problem form`
							: 'The guides and the problem form'}
						href="/my/help"
					/>
				</ul>
			</Card>
		{:else if v.kind === 'set-up'}
			<div class="m-12 s-6 setup" data-tour={v.card === 'card' ? 'first-run' : undefined}>
				{@render setUp(v.card)}
			</div>
		{/if}
	{/each}
</div>

<style>
	.greet {
		align-self: start;
	}
	.greet > :last-child {
		flex: none;
	}
	.later:empty {
		display: none;
	}
	.home {
		grid-auto-flow: dense;
	}
	.hello {
		margin: 0;
		font-size: var(--t-2xl, 1.75rem);
		font-weight: 700;
		line-height: 1.15;
		color: var(--ink);
		text-wrap: balance;
	}
	.line {
		margin: var(--s-2) 0 0;
		color: var(--ink2);
		font-size: var(--t-lg);
	}
	.quiet {
		margin: 0;
		color: var(--ink2);
	}
	.weeks {
		display: grid;
		gap: var(--s-5);
	}
	@media (min-width: 640px) {
		.weeks {
			grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
		}
	}
	.sub {
		margin: 0 0 var(--s-2);
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--ink2);
	}
	.body {
		margin: 0;
		color: var(--ink);
	}
	.body a {
		color: var(--acc);
		font-weight: 600;
	}
	.tiles {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	.tile-post {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
	}
	.tile-post img {
		width: 56px;
		height: 56px;
		object-fit: cover;
		border-radius: var(--r-md);
		flex: none;
	}
	.tile-post span {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.photos {
		grid-template-columns: repeat(3, minmax(0, 1fr));
	}
	.photos img {
		width: 100%;
		aspect-ratio: 1;
		object-fit: cover;
		border-radius: var(--r-md);
		display: block;
	}
	.setup {
		min-width: 0;
	}
</style>
