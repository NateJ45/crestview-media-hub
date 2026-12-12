<script lang="ts">
	// The home base (docs/TEAMS-PLAN.md "Home base", DESIGN.md "Home modules"). The greeting is
	// the page header (a title and one true line, as Midday and Apple Fitness do), not a card.
	// Under it, one headed Card per module on the 12-column grid, in the order `modulesFor`
	// gives; `cellsFor` (src/lib/home/layout.ts) fills the rows, so DOM order is visual order and
	// no row leaves a hole. The cards that need page state (the next Sunday and what to do, the
	// welcome panel, "Get set up") arrive as snippets, so this stays a drawing of plain module
	// views. A later module (resume, note, invite, Sunday mode) adds a `cellsFor` case and an
	// `{:else if}` block below.
	import type { Snippet } from 'svelte';
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { hideResumeItem } from '#lib/learn-mark.js';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { Button, Card, ListRow, ProgressBar } from '#lib/components/ui/index.js';
	import { cellsFor, helloFor, type HomeModule } from '#lib/home/index.js';
	import HomePlaces from './HomePlaces.svelte';
	import type { PlacedCell } from '#lib/home/layout.js';
	import { shortDate } from '#lib/team.js';
	import SundayMode from '#lib/components/home/SundayMode.svelte';
	import ShootDayCard from '#lib/components/home/ShootDayCard.svelte';
	import PrayerBand from '#lib/components/faith/PrayerBand.svelte';
	import type { HereState } from '#lib/arrivals.js';
	import type { LiveState } from '#lib/live-run.js';
	import type { SundayView } from '#lib/home/sunday/types.js';

	let {
		modules,
		hasLater,
		hasNeeds,
		ticket,
		needs,
		later,
		welcome,
		setUp,
		here = null,
		live = null,
		preview = false
	}: {
		modules: HomeModule[];
		/** The later Sundays, notes or path row have something to draw (else they ride in the ticket cell). */
		hasLater: boolean;
		/** Cover asks or open jobs have something to draw. */
		hasNeeds: boolean;
		/** Module 2, part one: the lead ticket (or the calm empty card). */
		ticket: Snippet<[{ empty: boolean }]>;
		/** Module 2, part two: cover asks and open jobs, a row of their own. */
		needs: Snippet;
		/** Module 2, part three: the later Sundays, notes and the path row. */
		later: Snippet;
		/** The newcomer welcome panel, under the header while someone is new. */
		welcome: Snippet;
		/** "Get set up" or the phone hint. */
		setUp: Snippet<[card: 'card' | 'install']>;
		/** The viewer's own "I'm here" state for Sunday mode's station. */
		here?: HereState | null;
		/** The live run's state while a service is being called (Sunday mode, during). */
		live?: LiveState | null;
		/** "Show this home as of": read only, and no "left home" mark is sent. */
		preview?: boolean;
	} = $props();

	// The hello follows the clock on this device, as My Sundays did.
	let hello = $state<string | null>(null);
	onMount(() => {
		if (!preview) hello = helloFor(new Date());
	});

	const find = <K extends HomeModule['view']['kind']>(kind: K) =>
		modules
			.map((m) => m.view)
			.find((v): v is Extract<HomeModule['view'], { kind: K }> => v.kind === kind);
	const greeting = $derived(find('greeting'));
	const nextView = $derived(find('next'));
	const resumeView = $derived(find('resume'));
	const newSince = $derived(find('new-since'));
	const teamWeek = $derived(find('team-week'));
	const faithView = $derived(find('faith'));
	const prayView = $derived(find('pray'));
	const together = $derived(find('together'));
	const help = $derived(find('help'));
	const chatView = $derived(find('chat'));
	const creativeView = $derived(find('creative'));
	const noteView = $derived(find('note'));
	const inviteView = $derived(find('invite'));
	const setUpView = $derived(find('set-up'));
	const sundayView = $derived(find('sunday') as SundayView | undefined);
	const shootDayView = $derived(find('shoot-day'));
	// How tall today's reading stands: one for each part it draws (layout.ts "Tucking").
	const faithParts = $derived(
		faithView
			? [
					faithView.faith.sunday,
					faithView.faith.prayer,
					faithView.faith.devotional.morning ?? faithView.faith.devotional.evening,
					faithView.faith.catechism
				].filter(Boolean).length
			: 0
	);
	const cells = $derived(cellsFor(modules, { hasLater, hasNeeds, faithParts }));
	// A tucked column is drawn as one stack: its head, then the tucked cards, before the reading.
	const groups = $derived.by(() => {
		const out: PlacedCell[][] = [];
		for (const c of cells) {
			if (c.tucked) continue;
			out.push(c.stack > 0 ? [c, ...cells.filter((x) => x.tucked)] : [c]);
		}
		return out;
	});
	const teamFirst = $derived(
		sundayView?.who === 'coordinator' && sundayView.phase === 'during' && !greeting?.welcome
	);

	// "New since your last visit" moves forward when someone leaves home (a POST, once), never
	// on a GET a prefetch could fire. Quiet = that visit had nothing new.
	const quiet = $derived(!newSince || newSince.caughtUp);
	onMount(() => {
		// A preview moves nothing: no mark is sent, and the server would refuse it anyway.
		if (preview) return;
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

	// The coordinators' note: open on its own once per version, then folded to one line. The
	// mark is written (a POST) the moment it first shows open, so the next visit folds it.
	// A folded note opens again from "Read the note again" and never unfolds on its own.
	let noteOpen = $state<boolean | null>(null);
	const noteIsOpen = $derived(noteOpen ?? noteView?.open ?? false);
	let markedVersion = '';
	$effect(() => {
		const n = noteView;
		if (!n?.open || markedVersion === n.version) return;
		markedVersion = n.version;
		// Stays open for this visit even after a reload of the page data folds it for the next.
		if (noteOpen === null) noteOpen = true;
		fetch('/my/home/mark', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ note: n.version })
		}).catch(() => {});
	});

	// Invitations: "I'm interested", "Take it back" and "Not now" are POSTs; the page then reloads
	// its data, so the card shows its thanks, or goes.
	let inviteBusy = $state('');
	async function inviteAct(key: string, action: 'interested' | 'withdraw' | 'notnow') {
		inviteBusy = `${action}:${key}`;
		try {
			await fetch('/my/home/invite', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ key, action })
			});
			await invalidateAll();
		} finally {
			inviteBusy = '';
		}
	}

	// A cleared picture that fails to load shows the drawn panel, never a blank tile.
	let broken = $state<Set<string>>(new Set());
	const spotsWords = (n: number) =>
		n > 0 ? `${n} ${n === 1 ? 'spot' : 'spots'} open` : 'Spots filled';
</script>

{#snippet head()}
	{#if greeting}
		<header class="home-head" data-tour="home-greeting">
			<div class="greet">
				<h1 class="hello">
					{greeting.welcome ? 'Welcome' : (hello ?? greeting.hello)}{greeting.name
						? `, ${greeting.name}`
						: ''}
				</h1>
				{#if greeting.line}<p class="line">{greeting.line}</p>{/if}
			</div>
		</header>
		{#if greeting.welcome}{@render welcome()}{/if}
	{/if}
{/snippet}

<div class="home-wrap" data-tour="home">
	<!-- A coordinator while a service is on leads with the team card; the greeting goes under it. -->
	{#if !teamFirst}{@render head()}{/if}

	<div class="dash home">
		{#each groups as g (g[0].key)}
			{#if g.length > 1}
				<!-- A tucked column (1280px up): the short card and the ones under it, each at its own
				     height. Below 1280px the stack dissolves (display: contents). -->
				<div class="dash-col cell stack" style="--d:{g[0].d}; --t:{g[0].t}">
					{#each g as c (c.key)}
						<div class="in" style="--t:{c.t}">{@render body(c)}</div>
					{/each}
				</div>
			{:else}
				<div
					class="dash-col cell"
					class:wide-only={g[0].key === 'places'}
					style="--d:{g[0].d}; --t:{g[0].t}"
				>
					{@render body(g[0])}
				</div>
			{/if}
		{/each}
	</div>
</div>

{#snippet body(c: PlacedCell)}
	{#if c.key === 'sunday' && sundayView}
		<SundayMode view={sundayView} {here} {live} {preview} />
		{#if teamFirst}{@render head()}{/if}
	{:else if c.key === 'shoot-day' && shootDayView}
		<ShootDayCard day={shootDayView.day} {preview} />
	{:else if c.key === 'ticket'}
		{@render ticket({ empty: nextView?.empty ?? false })}
		{#if !hasLater}{@render later()}{/if}
	{:else if c.key === 'later'}
		{@render later()}
	{:else if c.key === 'needs'}
		<div class="needs">{@render needs()}</div>
	{:else if c.key === 'resume' && resumeView}
		<!-- Module 3: Continue beside the title (Mimo, MasterClass), a thin bar with words only
					     once something is done (Netflix), then offers on the same left edge. Never "you
					     haven't ...". With nothing unfinished the card is just "Next up". -->
		<Card
			sem="path"
			title={resumeView.resume ? 'Pick up where you left off' : 'Next up'}
			pad="flush"
			tour="home-resume"
		>
			{#if resumeView.resume}
				{@const r = resumeView.resume}
				<div class="resume">
					<div class="top">
						<div class="who">
							<p class="rk">
								{r.kind === 'lesson' || r.kind === 'exam' ? `Course: ${r.where}` : r.where}
							</p>
							<h3 class="rt">{r.title}</h3>
						</div>
						<div class="go">
							<!-- With the ticket's "I'll be there" on screen, Continue is the quiet-weight outline. -->
							<Button
								full
								variant={nextView && !nextView.empty ? 'secondary' : 'primary'}
								iconEnd="arrow-right"
								href={r.href}
							>
								Continue
							</Button>
							<Button
								size="sm"
								variant="quiet"
								onclick={async () => {
									if (await hideResumeItem()) await invalidateAll();
								}}
							>
								Not now
							</Button>
						</div>
					</div>
					{#if r.progress && r.progress.done > 0}
						<ProgressBar
							value={r.progress.done}
							max={r.progress.total}
							label="Lessons in this course"
							unit="done"
						/>
					{/if}
				</div>
			{/if}
			{#if resumeView.nexts.length}
				<ul class="ui-list" class:after={!!resumeView.resume}>
					{#each resumeView.nexts as n (n.href)}
						<ListRow sem="path" title={n.text} meta={n.meta} href={n.href} />
					{/each}
				</ul>
			{/if}
		</Card>
	{:else if c.key === 'new-since' && newSince}
		<Card
			sem="news"
			title="New since your last visit"
			pad={newSince.caughtUp ? 'line' : 'flush'}
			tour="home-new-since"
		>
			{#if newSince.caughtUp}
				<p class="quiet">All caught up.</p>
			{:else}
				<ul class="ui-list">
					{#each newSince.items as it (it.kind + it.href + it.text)}
						<ListRow sem={it.sem} title={it.text} href={it.href} />
					{/each}
				</ul>
			{/if}
		</Card>
	{:else if c.key === 'pray' && prayView}
		<PrayerBand view={prayView.pray} tour="home-pray" />
	{:else if c.key === 'faith' && faithView}
		<!-- One quiet row (2026-12-06): the Daily Office the clock is in, else today's reading. -->
		<Card pad="flush" tour="home-faith">
			<ul class="ui-list">
				<ListRow
					sem="faith"
					title={faithView.faith.office ? `Pray ${faithView.faith.office.name}` : 'Today’s reading'}
					meta={faithView.faith.year.label}
					href={faithView.faith.office
						? `/my/office?office=${faithView.faith.office.id}`
						: '/my/faith'}
				/>
			</ul>
		</Card>
	{:else if c.key === 'team-week' && teamWeek}
		<Card sem="recap" title="Your team this week" pad="md" tour="home-team-week">
			<div class="weeks">
				{#each teamWeek.blocks as b (b.type)}
					{#if b.type === 'recap'}
						<section aria-label="Last Sunday">
							<h3 class="sub">Last Sunday</h3>
							<p class="body">
								{b.served === 1 ? '1 person' : `${b.served} people`} served on {shortDate(b.date)}.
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
									<li class="ph-tile">
										<span class="ph-frame">
											{#if broken.has(ph.id)}
												<PhotoPlaceholder tone="photo" icon="camera" height="100%" />
											{:else}
												<img
													src={ph.src}
													alt={ph.alt}
													loading="lazy"
													onerror={() => (broken = new Set(broken).add(ph.id))}
												/>
											{/if}
										</span>
									</li>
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
	{:else if c.key === 'note' && noteView}
		{#if noteIsOpen}
			<!-- A notice card on the page, never a modal (Monzo's notice, Notion's announcement). -->
			<Card sem="news" title={noteView.title} pad="md" tour="home-note">
				<div class="note">
					<p class="note-body">{noteView.body}</p>
					<div class="note-actions">
						<Button variant="quiet" size="sm" onclick={() => (noteOpen = false)}>
							Fold the note
						</Button>
					</div>
				</div>
			</Card>
		{:else}
			<button type="button" class="fold" data-tour="home-note" onclick={() => (noteOpen = true)}>
				<Icon name="megaphone" size={18} />
				<span class="fold-t">Read the note again</span>
				<span class="fold-s">{noteView.title}</span>
				<Icon name="chevron" size={16} />
			</button>
		{/if}
	{:else if c.key === 'invite' && inviteView}
		<Card sem="try-new" title="Try something new" pad="md" tour="home-invite">
			<ul class="invites">
				{#each inviteView.cards as k (k.key)}
					<li class="invite">
						<h3 class="inv-name">{k.name}</h3>
						{#if k.state === 'thanks'}
							<p class="inv-text">Thanks, a leader will be in touch.</p>
							<div class="inv-acts">
								<Button
									variant="quiet"
									size="sm"
									busy={inviteBusy === `withdraw:${k.key}`}
									onclick={() => inviteAct(k.key, 'withdraw')}
								>
									Take it back
								</Button>
							</div>
						{:else}
							<p class="inv-text">{k.text}</p>
							<ul class="inv-facts">
								{#if k.time}<li>{k.time}</li>{/if}
								{#if k.need}<li>{k.need}</li>{/if}
								{#if k.openLine}<li>{k.openLine}</li>{/if}
							</ul>
							<div class="inv-acts">
								<Button
									size="sm"
									busy={inviteBusy === `interested:${k.key}`}
									onclick={() => inviteAct(k.key, 'interested')}
								>
									I'm interested
								</Button>
								<Button
									variant="quiet"
									size="sm"
									busy={inviteBusy === `notnow:${k.key}`}
									onclick={() => inviteAct(k.key, 'notnow')}
								>
									Not now<span class="visually-hidden">: {k.name}</span>
								</Button>
							</div>
						{/if}
					</li>
				{/each}
			</ul>
		</Card>
	{:else if c.key === 'together' && together}
		<Card label="This month, together" pad="md">
			<div class="strip">
				<h2 class="k">This month, together</h2>
				<ul class="phrases">
					{#each together.tiles as t (t.label)}
						<li><strong>{t.value}</strong> <span>{t.word}</span></li>
					{/each}
				</ul>
			</div>
		</Card>
	{:else if c.key === 'chat' && chatView}
		<Card sem="chat-mentions" title="Chat" pad="flush">
			<ul class="ui-list">
				{#if chatView.phrases.length}
					<ListRow
						sem="chat-mentions"
						title={chatView.phrases.join(', ')}
						meta="Waiting for you"
						href={chatView.href}
					/>
				{/if}
				{#if chatView.announcement}
					<ListRow
						sem="news"
						title={`Announcement from ${chatView.announcement.who}`}
						meta={`${chatView.announcement.place}: ${chatView.announcement.words}`}
						href={chatView.announcement.href}
					/>
				{/if}
			</ul>
		</Card>
	{:else if c.key === 'creative' && creativeView}
		<Card pad="flush">
			<ul class="ui-list">
				{#each creativeView.rows as r (r.key)}
					<ListRow sem={r.sem} title={r.title} meta={r.meta} href={r.href} />
				{/each}
			</ul>
		</Card>
	{:else if c.key === 'places'}
		<HomePlaces />
	{:else if c.key === 'help' && help}
		<!-- One quiet row (2026-12-06): no heading, no counts. -->
		<Card pad="flush">
			<ul class="ui-list">
				<ListRow
					sem="fixes"
					title="Something's wrong?"
					meta={help.creative ? 'Your kit bag and Creative help' : 'Quick fixes for your job'}
					href={help.creative ? '/my/help/creative' : '/my/help'}
				/>
			</ul>
		</Card>
	{:else if c.key === 'set-up' && setUpView}
		<div class="setup" data-tour={setUpView.card === 'card' ? 'first-run' : undefined}>
			{@render setUp(setUpView.card)}
		</div>
	{/if}
{/snippet}

<style>
	.home-wrap {
		display: flex;
		flex-direction: column;
		gap: var(--gutter);
		min-width: 0;
		/* The phone tab bar is fixed: the last card clears it. */
		padding-bottom: var(--s-4);
	}
	.home-head {
		display: grid;
		gap: var(--s-4);
		min-width: 0;
	}
	.greet {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
	}
	/* One grid, DOM order = visual order: each card says how wide it is from 640px. */
	.home {
		/* Each card keeps its own height: no hollow box beside a taller one. */
		align-items: start;
	}
	.home > .cell,
	.stack > .in {
		grid-column: span 12;
		min-width: 0;
	}
	/* "Go to" repeats the phone bar and its More sheet, so a phone never draws it (flow audit
	   2026-12-11, persona.ts `withPlaces`). */
	@media (max-width: 1023.98px) {
		.home > .wide-only {
			display: none;
		}
	}
	/* Below 1280px a tucked column dissolves: its cards are grid cells in DOM order. */
	.home > .stack {
		display: contents;
	}
	@media (min-width: 640px) and (max-width: 1279.98px) {
		.home > .cell,
		.stack > .in {
			grid-column: span var(--t);
		}
	}
	@media (min-width: 1280px) {
		.home > .cell {
			grid-column: span var(--d);
		}
		/* The short cards beside the reading: one column, each card at its own height. */
		.home > .stack {
			display: flex;
			flex-direction: column;
			gap: var(--gutter);
		}
	}
	.needs {
		display: grid;
		gap: var(--gutter);
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
		min-width: 0;
	}
	.needs > :global(div:not(:has(*))) {
		display: none;
	}
	/* Open jobs two across on a wide screen, so each button sits beside its own words. */
	@media (min-width: 1024px) {
		.needs:not(:has(:global(#requests *))) :global(#open-jobs .ui-list) {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			column-gap: var(--gutter);
		}
	}
	.hello {
		margin: 0;
		font-size: var(--t-2xl, 1.75rem);
		font-weight: var(--w-bold);
		line-height: var(--lh-tight);
		color: var(--ink);
		text-wrap: balance;
	}
	.line {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-lg);
	}
	.quiet {
		margin: 0;
		color: var(--ink2);
	}
	/* The same left edge as the offer rows below (ListRow pads with --card-pad). */
	.resume {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
		padding: var(--s-3) var(--card-pad) var(--s-3);
		container-type: inline-size;
	}
	.top {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}
	.who {
		min-width: 0;
	}
	.go {
		display: grid;
		gap: var(--s-2);
	}
	/* Wide enough: Continue sits beside the title, never a 960px bar. */
	@container (min-width: 26rem) {
		.top {
			grid-template-columns: minmax(0, 1fr) auto;
			align-items: center;
		}
		.go {
			grid-auto-flow: column;
			align-items: center;
		}
	}
	.rk {
		margin: 0 0 var(--s-1);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	/* "Not now" is the same quiet small button as on Get set up, with a real touch target and,
	   stacked on a phone, its text on the card's left edge. */
	.go :global(.btn.quiet) {
		min-height: 40px;
		justify-self: start;
		margin-inline-start: calc(var(--s-3) * -1);
	}
	@media (pointer: coarse) {
		.go :global(.btn.quiet) {
			min-height: 44px;
		}
	}
	@container (min-width: 26rem) {
		.go :global(.btn.quiet) {
			margin-inline-start: 0;
		}
	}
	/* A little air between the label row and the bar at Large text. */
	:global([data-text='large']) .resume :global(.pb) {
		gap: var(--s-3);
	}
	.rt {
		margin: 0;
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		color: var(--ink);
		overflow-wrap: anywhere;
	}
	.ui-list.after {
		border-top: 1px solid var(--ln);
	}
	.weeks {
		display: grid;
		gap: var(--s-5);
	}
	@media (min-width: 640px) {
		.weeks {
			/* One column while the card is narrow; more only when each block has room. */
			grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
		}
	}
	/* A phone shows the first two blocks only. */
	@media (max-width: 639.98px) {
		.weeks > :nth-child(n + 3) {
			display: none;
		}
	}
	.sub {
		margin: 0 0 var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.body {
		margin: 0;
		color: var(--ink);
	}
	.body a {
		color: var(--acc);
		font-weight: var(--w-semi);
	}
	.strip {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-2) var(--s-6, 2rem);
	}
	.k {
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		color: var(--ink);
	}
	.phrases {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-3) var(--s-6, 2rem);
	}
	.phrases strong {
		font-size: var(--t-xl, 1.5rem);
		font-variant-numeric: tabular-nums;
		color: var(--ink);
	}
	.phrases span {
		color: var(--ink2);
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
		border-radius: var(--r-sm);
		flex: none;
	}
	.tile-post span {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.photos {
		grid-template-columns: repeat(auto-fill, minmax(7rem, 9rem));
	}
	.ph-tile {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
	}
	.ph-frame {
		display: block;
		position: relative;
		aspect-ratio: 4 / 3;
		border-radius: var(--r-sm);
		overflow: hidden;
		box-shadow: var(--elev-flat);
	}
	.ph-frame :global(img),
	.ph-frame :global(.ph) {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		min-height: 0;
		object-fit: cover;
		border-radius: 0;
		display: block;
	}
	.setup {
		min-width: 0;
	}
	.note {
		display: grid;
		gap: var(--s-3);
		max-width: 64ch;
	}
	.note-actions {
		/* The quiet button's own padding would indent its word from the text above. */
		margin-inline-start: calc(var(--s-4) * -1);
	}
	.note-body {
		margin: 0;
		color: var(--ink);
		white-space: pre-line;
	}
	/* The folded note: one quiet row, the whole row is the button. */
	.fold {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		min-height: var(--ctl, 44px);
		padding: var(--s-2) var(--s-4);
		border: 1px solid var(--edge);
		border-radius: var(--r-sm);
		background: var(--surface, transparent);
		color: var(--ink);
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.fold:hover {
		background: var(--hover, var(--edge));
	}
	.fold-t {
		font-weight: var(--w-semi);
	}
	.fold-s {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--ink2);
	}
	.invites {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-5);
	}
	@media (min-width: 640px) {
		.invites {
			grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
		}
	}
	/* One invitation on a phone. */
	@media (max-width: 639.98px) {
		.invites > :nth-child(n + 2) {
			display: none;
		}
	}
	.invite {
		display: grid;
		gap: var(--s-2);
		align-content: start;
		min-width: 0;
	}
	.inv-name {
		margin: 0;
		font-size: var(--t-md, 1.05rem);
		font-weight: var(--w-semi);
		color: var(--ink);
	}
	/* A readable line length, so one invitation on a wide card does not run edge to edge. */
	.inv-text {
		margin: 0;
		max-width: 60ch;
		color: var(--ink);
	}
	/* Time, confidence and open-Sundays lines are all the secondary size, together. */
	.inv-facts {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-1);
		max-width: 60ch;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.inv-facts li {
		font-size: inherit;
	}
	.inv-acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin-top: var(--s-2);
	}
	.inv-acts :global(.btn),
	.note-actions :global(.btn) {
		min-height: 40px;
	}
	@media (pointer: coarse) {
		.inv-acts :global(.btn),
		.note-actions :global(.btn) {
			min-height: 44px;
		}
	}
	/* A quiet button that starts a row (Take it back) puts its label on the text's left edge. */
	.inv-acts :global(.btn.quiet:first-child) {
		margin-inline-start: calc(var(--s-4) * -1);
	}
</style>
