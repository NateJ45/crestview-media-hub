<script lang="ts">
	// Sunday mode (docs/TEAMS-PLAN.md "Sunday mode", DESIGN.md "Sunday mode"): the home on a
	// service day. One panel under the greeting that changes with the phase (the evening before,
	// arriving, during, after) and with who is looking (on duty, on a team, social, coordinator).
	// Built from the console pieces the team area already has: `CueTile` for a station, the
	// service lamp, the live Now panel and the help sheet. The blocks and their order come from
	// `sundayBlocks` (src/lib/home/sunday/blocks.ts); this only draws them. Lamps carry a word,
	// only live things pulse, "Not here yet" is neutral, and nothing here uses GSAP.
	import { serviceName, jobName } from '#lib/catalog.js';
	import { invalidate } from '$app/navigation';
	import { onMount, untrack } from 'svelte';
	import Icon from '../Icon.svelte';
	import PhotoPlaceholder from '../PhotoPlaceholder.svelte';
	import { Avatar, Button, Card, CueTile, ListRow, StatusLamp, StatusMark } from '../ui/index.js';
	import HereButton from '../team/HereButton.svelte';
	import LiveNow from '../live/LiveNow.svelte';
	import { sundayShelved } from '#lib/sunday-shelf.js';
	import LiveHelp from '../live/LiveHelp.svelte';
	import DayHelp from './DayHelp.svelte';
	import ShootDayCard from './ShootDayCard.svelte';
	import { JOB_ICON } from '#lib/cue-grid.js';
	import { LiveRunClient, liveSocket } from '#lib/live-run-client.svelte.js';
	import { plural } from '#lib/format.js';
	import { shortDate, timeWords } from '#lib/team.js';
	import type { HereState } from '#lib/arrivals.js';
	import { emptyLiveState, type LiveState } from '#lib/live-run.js';
	import type { SundayBlock, SundayView } from '#lib/home/sunday/types.js';

	let {
		view,
		here,
		live,
		preview
	}: {
		view: SundayView;
		/** The viewer's own check-in state for today, or null (switch off, or not on today). */
		here: HereState | null;
		/** The live run's state while a service is being called (never in a preview). */
		live: LiveState | null;
		/** A coordinator's "show this home as of": everything inside is read only. */
		preview: boolean;
	} = $props();

	// svelte-ignore state_referenced_locally
	const lr = new LiveRunClient(live ?? emptyLiveState(), liveSocket(), () =>
		invalidate('live:data')
	);
	$effect(() => {
		const next = live;
		untrack(() => lr.apply(next ?? emptyLiveState()));
	});
	onMount(() => {
		if (live && !preview) lr.start();
	});
	const running = $derived(lr.state.run?.state === 'live' ? lr.state.run : null);

	const heading = $derived(
		{
			eve: { word: 'Tomorrow', icon: 'calendar' },
			arrive: { word: 'Today', icon: 'clock' },
			during: { word: 'On now', icon: 'live' },
			after: { word: 'Thank you', icon: 'check' }
		}[view.phase] as { word: string; icon: 'calendar' | 'clock' | 'live' | 'check' }
	);
	const streamLive = $derived(
		view.blocks.some((b) => b.type === 'stream' && b.stream?.state === 'live') || !!running
	);

	const hereLamp = $derived(
		here
			? here.checkedInAt
				? { word: 'Here', state: 'here' as const }
				: { word: 'Not here yet', state: 'notyet' as const }
			: null
	);
	const wide = (b: SundayBlock) =>
		b.type === 'station' ||
		b.type === 'follow' ||
		b.type === 'coordinator' ||
		b.type === 'tomorrow' ||
		b.type === 'with';
</script>

<section class="sunday" class:preview aria-label={heading.word} data-tour="home-sunday">
	<header class="head">
		<h2 class="word"><Icon name={heading.icon} size={18} stroke={2.4} />{heading.word}</h2>
		{#if streamLive && view.who !== 'coordinator'}<StatusLamp state="live" />{/if}
	</header>

	<div class="blocks">
		{#each view.blocks as b (b.type)}
			<div class="block" class:wide={wide(b)}>
				{#if b.type === 'station'}
					<section class="lead" aria-label="Your station{b.jobs.length > 1 ? 's' : ''}">
						<div class="station">
							<ul class="tiles">
								{#each b.jobs as j, i (j.role + j.service + i)}
									<li>
										<CueTile
											color="var(--{j.tone})"
											icon={JOB_ICON[j.tone]}
											label={jobName(j.role)}
											lamp={hereLamp?.word}
											lampState={hereLamp?.state}
											tag="Yours"
											tagIcon="user"
											you
										>
											<span class="time">{j.time ? timeWords(j.time) : 'See the notes'}</span>
											<span class="sub">{j.room}</span>
											<span class="sub">{serviceName(j.service)}</span>
										</CueTile>
									</li>
								{/each}
							</ul>
							{#if !b.compact}
								<div class="side">
									{#if b.jobs[0]?.arrive}
										<p class="arrive">
											<Icon name="clock" size={18} stroke={2.3} />
											Arrive by <strong>{timeWords(b.jobs[0].arrive)}</strong>
										</p>
									{/if}
									<!-- "I'm here" is a write: never drawn in a preview. -->
									{#if !preview}<HereButton {here} variant="primary" />{/if}
									<!-- With "I'm here" switched off the checklist is the day's one primary button. -->
									{#if b.checklist}
										<Button
											variant={here && !preview ? 'secondary' : 'primary'}
											href="/my/checklist"
											icon="list"
											full
										>
											Checklist, {b.checklist.done} of {b.checklist.steps}
										</Button>
									{/if}
									{#if b.orderIn !== null}
										<Button
											variant="secondary"
											href="/my/schedule/next?tab=order"
											icon="slides"
											full
										>
											{b.orderIn ? 'Order of service' : 'Order of service (the usual order)'}
										</Button>
									{/if}
								</div>
							{/if}
						</div>
					</section>
				{:else if b.type === 'tomorrow'}
					<Card sem="next-sundays" title="Tomorrow" pad="md">
						<ul class="plain">
							{#each b.jobs as j, i (j.role + j.service + i)}
								<li>
									<strong>{jobName(j.role)}</strong>
									{j.time ? `at ${timeWords(j.time)}` : ''}, {j.room}.
									{#if j.arrive}Arrive by {timeWords(j.arrive)}.{/if}
								</li>
							{/each}
						</ul>
						<p class="line">
							{#if b.confirmed}
								<StatusMark>You've said you'll be there</StatusMark>
							{:else}
								<StatusMark tone="neutral">Not answered yet</StatusMark>
								<a href="#answer">Answer below</a>
							{/if}
							<span class="gap">
								{b.orderIn ? 'The order of service has come in.' : 'The order is not in yet.'}
							</span>
						</p>
					</Card>
				{:else if b.type === 'follow'}
					{#if running}
						<LiveNow {lr} jobs={lr.state.mine} orderHref="/my/schedule/next?tab=order" />
					{:else}
						<Card sem="slides-live" title="The service is on" pad="md">
							<p class="line">
								Nobody is calling it from the hub, so the order of service is your guide.
							</p>
							<div class="row">
								<Button variant="secondary" href="/my/schedule/next?tab=order" icon="slides">
									Open the order
								</Button>
								<Button variant="quiet" href="/my/schedule/next" icon="team">Who's on</Button>
							</div>
						</Card>
					{/if}
				{:else if b.type === 'help'}
					<div class="helpbar">
						{#if running && !preview}<LiveHelp {lr} />{:else}<DayHelp {preview} />{/if}
					</div>
				{:else if b.type === 'who'}
					{#if b.services.length}
						<Card label="Who is on" title="Who's on today" pad="md">
							<div class="svcs">
								{#each b.services as s (s.name)}
									<section aria-label={serviceName(s.name)}>
										<h3 class="sub">
											{serviceName(s.name)}{s.time ? `, ${timeWords(s.time)}` : ''}
										</h3>
										<p class="names">
											{s.people.map((p) => `${p.name} (${jobName(p.role)})`).join(', ') ||
												'Nobody yet'}
										</p>
										{#if s.open > 0}
											<p class="gap">{plural(s.open, 'job')} still open.</p>
										{/if}
									</section>
								{/each}
							</div>
						</Card>
					{/if}
				{:else if b.type === 'with'}
					<Card label="Serving with you" title="Serving with you" pad="md">
						<ul class="with">
							{#each b.people as p, i (p.name + p.role + p.service + i)}
								<li>
									<Avatar name={p.name} size={32} />
									<span class="with-words">
										<span class="with-name">{p.name}</span>
										<span class="with-role">{jobName(p.role)}, {serviceName(p.service)}</span>
									</span>
								</li>
							{/each}
						</ul>
					</Card>
				{:else if b.type === 'stream'}
					<Card label="Watch the stream" pad="md">
						<div class="streamrow">
							{#if b.stream}
								<StatusLamp state={b.stream.state} label={b.stream.label} />
							{/if}
							<Button variant="secondary" href="/watch" icon="live">Watch the stream</Button>
						</div>
					</Card>
				{:else if b.type === 'order'}
					<Card label="Order of service" pad="flush">
						<ul class="ui-list">
							<ListRow
								sem="order"
								title="Order of service"
								meta={b.orderIn ? 'This Sunday’s order has come in' : 'Not in yet'}
								href="/my/schedule/next?tab=order"
							/>
						</ul>
					</Card>
				{:else if b.type === 'shoot' && b.day}
					<!-- A shoot the viewer holds a spot on rides with their station: the full card. -->
					<ShootDayCard day={b.day} {preview} />
				{:else if b.type === 'shoot'}
					<Card sem="shoots" title="Today's shoot" pad="md">
						{#if b.shoot}
							<ul class="ui-list flat">
								<ListRow
									sem="shoots"
									title={b.shoot.title}
									meta="{timeWords(b.shoot.start)}{b.shoot.place ? `, ${b.shoot.place}` : ''}"
									href="/my/shoots"
								/>
							</ul>
						{:else if b.shots.length}
							<h3 class="sub">Starting shots</h3>
							<ul class="plain shots">
								{#each b.shots as s (s)}<li>{s}</li>{/each}
							</ul>
						{:else}
							<PhotoPlaceholder tone="photo" icon="camera" height="9rem" />
						{/if}
					</Card>
				{:else if b.type === 'desk'}
					<Card sem="social" title="On the desk today" pad="md">
						{#if b.posts.length}
							<ul class="ui-list flat">
								{#each b.posts as p (p.id)}
									<ListRow title={p.title} meta={p.state} href="/my/social/{p.id}" />
								{/each}
							</ul>
						{:else}
							<p class="line">Nothing planned for today.</p>
						{/if}
						{#if b.clips > 0}
							<p class="line">
								<a href="/my/social">{plural(b.clips, 'sermon clip')} to make after the service</a>
							</p>
						{/if}
					</Card>
				{:else if b.type === 'coordinator'}
					<Card sem="next-sundays" title="Today, for the team" pad="md">
						<ul class="phrases">
							<li>
								<strong>{b.gaps}</strong>
								<span>{b.gaps === 1 ? 'job still open' : 'jobs still open'}</span>
							</li>
							<li>
								<strong>{b.confirmed.yes} of {b.confirmed.of}</strong>
								<span>said they'll be there</span>
							</li>
							{#if b.arrivals}
								<li>
									<strong>{b.arrivals.here} of {b.arrivals.expected}</strong>
									<span>are here</span>
								</li>
							{/if}
						</ul>
						<div class="row">
							{#if b.run}<StatusLamp state="live" />{/if}
							<Button variant="secondary" href="/admin" icon="list">Open Today</Button>
							{#if !sundayShelved('live-run')}
								<Button variant="secondary" href="/admin/live" icon="live">
									{b.run ? `Calling ${serviceName(b.run.service)}` : 'Call the service'}
								</Button>
							{/if}
						</div>
					</Card>
				{:else if b.type === 'after'}
					<Card
						sem="recap"
						title="Thank you for today"
						link={{ href: '/my?week=1', label: 'Back to the week' }}
						pad="md"
					>
						{#if b.served}<p class="line">Thank you for serving this morning.</p>{/if}
						<ul class="ui-list flat">
							{#if b.thanks > 0}
								<ListRow
									sem="news"
									title={b.thanks === 1 ? '1 thank you for you' : `${b.thanks} thank yous for you`}
									href="/my/for-you"
								/>
							{/if}
							{#if b.recap}
								<ListRow
									sem="recap"
									title="Your part of the Sunday recap"
									meta={shortDate(b.recap)}
									href="/my/recap/{b.recap}"
								/>
							{/if}
						</ul>
					</Card>
				{/if}
			</div>
		{/each}
	</div>
</section>

<style>
	.sunday {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--s-3);
	}
	.word {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
		color: var(--ink2);
	}
	.lead {
		min-width: 0;
	}
	.blocks {
		display: grid;
		gap: var(--gutter);
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
		align-items: start;
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	.block {
		min-width: 0;
	}
	.block.wide {
		grid-column: 1 / -1;
	}
	.station {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-4);
		align-items: stretch;
	}
	.tiles {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
		flex: 1 1 17rem;
		min-width: 0;
		max-width: 100%;
	}
	.tiles > li {
		width: min(100%, 17rem);
		min-width: 0;
	}
	.time {
		display: block;
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		font-family: var(--font-num);
		font-variant-numeric: tabular-nums;
		line-height: var(--lh-tight);
	}
	.sub {
		display: block;
		font-size: var(--t-sm);
		opacity: 0.85;
	}
	.side {
		display: grid;
		align-content: center;
		gap: var(--s-3);
		flex: 1 1 14rem;
		min-width: 0;
	}
	.arrive {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		color: var(--ink);
	}
	h3.sub {
		margin: 0 0 var(--s-1);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
		opacity: 1;
	}
	.plain {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	.shots {
		list-style: disc;
		padding-inline-start: 1.2em;
	}
	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		margin: var(--s-2) 0 0;
		color: var(--ink);
	}
	.line a,
	.line :global(a) {
		color: var(--acc);
		font-weight: var(--w-semi);
	}
	.gap {
		color: var(--ink2);
		margin: 0;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin-top: var(--s-3);
	}
	.with {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
		gap: var(--s-3) var(--s-4);
	}
	.with li {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
	}
	.with-words {
		display: grid;
		min-width: 0;
		text-align: start;
	}
	.with-name {
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
		overflow-wrap: anywhere;
	}
	.with-role {
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
	}
	.svcs {
		display: grid;
		gap: var(--s-4);
	}
	.names {
		margin: 0;
		color: var(--ink);
		overflow-wrap: anywhere;
	}
	.streamrow {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
	}
	.helpbar {
		max-width: 28rem;
	}
	.phrases {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-2) var(--s-6, 2rem);
	}
	.phrases strong {
		font-size: var(--t-xl, 1.5rem);
		font-variant-numeric: tabular-nums;
		color: var(--ink);
	}
	.phrases span {
		color: var(--ink2);
	}
	@media (prefers-reduced-motion: no-preference) {
		.sunday {
			animation: sunday-in var(--dur-enter, 200ms) var(--ease-out, ease-out) both;
		}
	}
	@keyframes sunday-in {
		from {
			opacity: 0;
			transform: translateY(4px);
		}
	}
</style>
