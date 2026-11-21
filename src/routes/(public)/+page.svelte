<script lang="ts">
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import TryForm from '#lib/components/public/TryForm.svelte';
	import {
		Badge,
		Button,
		Card,
		ListRow,
		ProgressBar,
		SectionHeader
	} from '#lib/components/ui/index.js';
	import {
		livestreamUrl,
		news,
		streamedService,
		thisSunday as fallbackSunday,
		verse
	} from '#lib/content/hub.js';
	const thisSunday = $derived(page.data.sunday ?? fallbackSunday);
	import { coordinators, joinFacts, tryHref } from '#lib/content/involved.js';
	import { jobDetails, jobIcon, jobTime } from '#lib/content/jobs.js';
	import { photoSrc, photoSrcset, photos } from '#lib/content/photos.js';
	import { guideMeta, startHere } from '#lib/content/learn.js';
	import { reveal, vtName } from '#lib/motion.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const OPEN_WEEKS = 8;
	const roles = $derived(data.roles ?? []);
	const openTotal = $derived(roles.reduce((n, r) => n + r.sundays, 0));
	const busiest = $derived(
		roles.reduce<(typeof roles)[number] | null>(
			(a, r) => (r.sundays > (a?.sundays ?? 0) ? r : a),
			null
		)
	);
	const open = $derived(roles.filter((r) => r.sundays > 0));
	const covered = $derived(roles.filter((r) => r.sundays === 0));
	const starters = jobDetails.flatMap((j) => {
		const guide = startHere(j.key);
		return guide ? [{ key: j.key, name: j.name, guide }] : [];
	});

	const live = $derived(streamedService(thisSunday.services));
	const firstSentence = (t: string) => t.split(/(?<=\.)\s/)[0];
	const toneOf = (name: string) => (name === 'Traditional' ? 'svcT' : 'svcC');
	const team = `${coordinators.slice(0, -1).join(', ')} and ${coordinators.at(-1)}`;
</script>

<svelte:head>
	<title>Crestview Media Team</title>
	<meta
		name="description"
		content="The Crestview Media Team runs the sound, the screens and the live stream. Come and try a Sunday: no experience needed."
	/>
</svelte:head>

<!-- The first screen, edge to edge: the story, one action, and this Sunday. -->
<section class="hero" aria-labelledby="hero-h">
	<img
		class="hero-img"
		src={photoSrc(photos.hero, 1200)}
		srcset={photoSrcset(photos.hero)}
		sizes="100vw"
		alt={photos.hero.alt}
		width={photos.hero.width}
		height={photos.hero.height}
		fetchpriority="high"
	/>
	<div class="scrim" aria-hidden="true"></div>
	<div class="hero-in">
		<div class="hero-body">
			<h1 id="hero-h">Help every Sunday reach everyone</h1>
			<p class="hero-lede">
				The Media Team runs the sound, the screens and the live stream at Crestview. No experience
				needed: you learn it one Sunday at a time, with someone beside you.
			</p>
			<div class="hero-act">
				<Button href={tryHref} size="lg" iconEnd="arrow-right">Try a Sunday</Button>
				<a class="hero-link tap" href="/jobs">Meet the four jobs</a>
			</div>
		</div>

		<section class="sunday" aria-labelledby="sunday-h">
			<h2 id="sunday-h">
				{thisSunday.title}
				<span class="sunday-date">{thisSunday.date.split(',')[0]}</span>
			</h2>
			<ul class="services">
				{#each thisSunday.services as s (s.name)}
					<li>
						<span class="svc-time">{s.time}</span>
						<span class="svc-text">
							<Badge tone={toneOf(s.name)} dot>{s.name}</Badge>
							<span class="svc-room">{s.room}{s.streamed ? ', live stream too' : ''}</span>
						</span>
					</li>
				{/each}
			</ul>
			{#if thisSunday.sermonPassage}
				<p class="passage"><strong>Sermon passage:</strong> {thisSunday.sermonPassage}</p>
			{/if}
			<div class="sun-act">
				{#if live && livestreamUrl}
					<Button href={livestreamUrl} variant="secondary" icon="play">Watch live</Button>
				{/if}
				<Button href="/this-sunday.ics" variant="quiet" icon="calendar">Add to calendar</Button>
			</div>
		</section>
	</div>
</section>

<div class="page-wrap">
	<!-- The four jobs: the lead of the second screen -->
	<section class="jobs-block" aria-labelledby="jobs-h">
		<SectionHeader
			id="jobs-h"
			title="Four jobs, and you can start any of them"
			lede="Each one keeps a part of Sunday going. Pick the one that sounds like you."
			link={{ href: '/jobs', label: 'All about the jobs' }}
		/>
		<ul class="jobs" role="list">
			{#each jobDetails as job, i (job.key)}
				<li use:reveal={{ index: i }}>
					<Card href="/jobs#tab-{job.key}" pad="flush" job={job.key}>
						<div class="media" style:view-transition-name={vtName('job', job.key)}>
							<PhotoPlaceholder
								tone={job.key}
								icon={jobIcon[job.key]}
								photo={job.photo}
								sizes="(min-width: 1280px) 22vw, (min-width: 640px) 45vw, 100vw"
							/>
						</div>
						<div class="job-body">
							<h3 class="job-name">
								<span
									class="job-ic"
									style:color="var(--{job.key})"
									style:background="var(--{job.key}bg)"
									aria-hidden="true"
								>
									<Icon name={jobIcon[job.key]} size={22} />
								</span>{job.name}
							</h3>
							<p class="job-text">{firstSentence(job.text)}</p>
							<p class="job-meta"><Icon name="clock" size={18} />{jobTime[job.key]}</p>
						</div>
					</Card>
				</li>
			{/each}
		</ul>
	</section>

	<div class="dash">
		<!-- Where we need people: bars only when there are gaps -->
		<Card
			class="s-5 m-12"
			title="Where we need people"
			figure="next {OPEN_WEEKS} Sundays"
			link={{ href: '/get-involved', label: 'How to start' }}
		>
			{#if openTotal === 0}
				<p class="roles-lede">
					<strong>Every job is covered for the next {OPEN_WEEKS} Sundays.</strong> New people are still
					welcome: more hands means fewer Sundays each.
				</p>
				{#if roles.length}
					<ul class="covered" role="list">
						{#each roles as r (r.key)}
							<li>
								<span class="ok-tick" aria-hidden="true">
									<Icon name="check" size={16} stroke={3} />
								</span>
								<span class="covered-words"><strong>{r.job}</strong> covered</span>
							</li>
						{/each}
					</ul>
				{/if}
			{:else}
				{#if busiest}
					<p class="roles-lede">
						We need the most help on <strong>{busiest.job}</strong>. One Sunday a month makes a real
						difference, and you would never be on your own.
					</p>
				{/if}
				<div class="roles">
					{#each open as r (r.key)}
						<ProgressBar
							value={r.sundays}
							max={OPEN_WEEKS}
							label={r.job}
							unit="Sundays still need someone"
							tone={r.key}
							status={r.sundays === busiest?.sundays ? 'Most needed' : 'Needed'}
							statusTone="warn"
						/>
					{/each}
				</div>
				{#if covered.length}
					<ul class="covered" role="list">
						{#each covered as r (r.key)}
							<li>
								<span class="ok-tick" aria-hidden="true">
									<Icon name="check" size={16} stroke={3} />
								</span>
								<span class="covered-words"><strong>{r.job}</strong> covered</span>
							</li>
						{/each}
					</ul>
				{/if}
			{/if}
			<div class="roles-act">
				<Button href={tryHref} variant="secondary" iconEnd="arrow-right">Try a Sunday</Button>
			</div>
		</Card>

		<Card class="s-4 m-6" title="What the team is up to" pad="flush">
			<ul class="ui-list">
				{#each news as item (item.when)}
					<li>
						<div class="news">
							<Badge tone={item.tone} dot>{item.when}</Badge>
							<p>{item.text}</p>
							{#if item.link}
								<a class="news-link" href={item.link.href}>
									{item.link.label}<Icon name="arrow-right" size={18} />
								</a>
							{/if}
						</div>
					</li>
				{/each}
			</ul>
		</Card>

		<section class="verse-card s-3 m-6" aria-labelledby="verse-h">
			<h2 id="verse-h">Verse of the day</h2>
			<blockquote class="verse">
				<p>{verse.text}</p>
				<footer>{verse.reference}</footer>
			</blockquote>
			<p class="notice">{verse.notice}</p>
		</section>

		<!-- The people, and something to watch at home -->
		<section class="story s-7 m-12" aria-labelledby="story-h" use:reveal>
			<div class="story-photo">
				<PhotoPlaceholder
					photo={photos.visitor}
					sizes="(min-width: 1280px) 25vw, (min-width: 1024px) 40vw, 100vw"
				/>
			</div>
			<div class="story-body">
				<h2 id="story-h" class="story-h">{team} will show you the ropes</h2>
				<p class="story-text">
					They look after the rota and help everyone who joins. Your first Sunday, one of them, or
					someone they trust, sits right beside you. Ask anything, before, during or after the
					service.
				</p>
				<ul class="ui-list story-rows">
					<ListRow
						title="How a Sunday comes together"
						meta="From Tuesday's slides to the live stream"
						href="/sunday"
					/>
				</ul>
			</div>
		</section>

		<Card
			class="s-5 m-12"
			title="Learn it at home first"
			figure="free"
			figureTone="ok"
			link={{ href: '/learn', label: 'All the guides' }}
			pad="flush"
		>
			<ul class="ui-list">
				{#each starters as s (s.key)}
					<ListRow title={s.guide.title} meta="{s.name}. {guideMeta(s.guide)}" href={s.guide.href}>
						{#snippet leading()}
							<span
								class="job-ic"
								style:color="var(--{s.key})"
								style:background="var(--{s.key}bg)"
								aria-hidden="true"
							>
								<Icon name={jobIcon[s.key]} size={22} />
							</span>
						{/snippet}
					</ListRow>
				{/each}
			</ul>
		</Card>
	</div>

	<!-- The way in: the form itself, not a link to one -->
	<section class="join" aria-labelledby="join-h" use:reveal>
		<div class="join-words">
			<h2 id="join-h">Come and try a Sunday</h2>
			<p class="join-lede">
				Nobody starts knowing how. You sit beside someone who does, and see if you like it.
			</p>
			<dl class="facts">
				{#each joinFacts as f (f.label)}
					<div>
						<dt>{f.label}</dt>
						<dd>{f.text}</dd>
					</div>
				{/each}
			</dl>
		</div>
		<div class="join-form">
			<TryForm idPrefix="home-try" />
		</div>
	</section>
</div>

<style>
	/* ---------- First screen ---------- */
	.hero {
		position: relative;
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		min-height: 560px;
		overflow: hidden;
		background: var(--chrome);
		color: var(--side-ink-strong);
		isolation: isolate;
	}
	.hero-img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: 50% 30%;
		z-index: -2;
	}
	/* Navy from the bottom and the left, so the words read on any part of the photo. */
	.scrim {
		position: absolute;
		inset: 0;
		z-index: -1;
		background:
			linear-gradient(
				180deg,
				rgba(3, 40, 104, 0) 10%,
				rgba(3, 40, 104, 0.62) 42%,
				rgba(2, 22, 60, 0.96) 100%
			),
			linear-gradient(90deg, rgba(2, 22, 60, 0.55), rgba(2, 22, 60, 0) 70%);
	}
	.hero-in {
		display: grid;
		gap: var(--s-6);
		width: 100%;
		max-width: var(--public-max);
		margin-inline: auto;
		padding: 140px var(--gutter) var(--s-5);
	}
	.hero-body {
		display: grid;
		gap: var(--s-4);
		max-width: 46rem;
	}
	h1 {
		font-family: var(--serif);
		font-weight: 600;
		font-size: clamp(40px, 5.6vw, 84px);
		line-height: 1.02;
		letter-spacing: -0.015em;
		text-wrap: balance;
	}
	.hero-lede {
		max-width: 38rem;
		font-size: clamp(20px, 1.5vw, 23px);
		line-height: 1.45;
		color: var(--side-ink-strong);
	}
	.hero-act {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3) var(--s-5);
		margin-top: var(--s-2);
	}
	/* The primary button on the photo: white so it reads on any part of the image. */
	.hero-act :global(.btn.primary) {
		background: #ffffff;
		color: #032868;
	}
	.hero-link {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		color: var(--side-ink-strong);
		font-weight: 700;
		font-size: var(--t-base);
		text-decoration: underline;
		text-underline-offset: 4px;
		text-decoration-thickness: 2px;
	}
	.hero-link:focus-visible {
		outline-color: var(--side-ink-strong);
	}

	/* This Sunday: a solid card on the photo, so the times are never hard to read. */
	.sunday {
		display: grid;
		gap: var(--s-3);
		padding: var(--s-5);
		border-radius: var(--r-lg);
		background: var(--sf);
		color: var(--ink);
		box-shadow: var(--e-3);
	}
	.sunday h2 {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-1) var(--s-3);
		font-size: var(--t-md);
		line-height: 1.2;
	}
	.sunday-date {
		font-weight: 600;
		color: var(--sky);
	}
	.services {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	.services li {
		min-width: 0;
		flex-wrap: wrap;
		display: flex;
		align-items: center;
		gap: var(--s-4);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-md);
		background: var(--sf2);
	}
	.svc-time {
		font-size: var(--t-xl);
		font-weight: 700;
		line-height: 1.1;
		font-variant-numeric: tabular-nums;
		color: var(--ink);
		min-width: 4.2ch;
	}
	.svc-text {
		display: grid;
		gap: var(--s-1);
		justify-items: start;
	}
	.svc-room {
		color: var(--ink2);
	}
	.passage {
		color: var(--ink2);
	}
	.passage strong {
		color: var(--ink);
	}
	.sun-act {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-3);
	}

	/* ---------- Jobs ---------- */
	.jobs-block {
		display: grid;
		gap: var(--s-5);
	}
	.jobs {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--gutter);
	}
	.jobs li {
		display: grid;
	}
	.media {
		aspect-ratio: 3 / 2;
		overflow: hidden;
	}
	.media :global(.photo),
	.media :global(.ph) {
		border-radius: 0;
		transition: transform var(--dur-3) var(--ease-out);
	}
	@media (hover: hover) {
		.jobs :global(a:hover .photo) {
			transform: scale(1.03);
		}
	}
	.job-body {
		display: grid;
		gap: var(--s-3);
		padding: var(--s-5);
	}
	.job-name {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		font-size: var(--t-md);
		font-weight: 700;
		color: var(--ink);
	}
	.job-ic {
		display: inline-grid;
		place-items: center;
		width: 40px;
		height: 40px;
		border-radius: var(--r-sm);
	}
	.job-text {
		line-height: 1.5;
		color: var(--ink2);
	}
	.job-meta {
		display: flex;
		align-items: flex-start;
		gap: var(--s-2);
		font-size: var(--t-base);
		color: var(--ink);
	}
	.job-meta :global(svg) {
		flex: none;
		margin-top: 3px;
		color: var(--ink3);
	}

	/* ---------- Where we need people ---------- */
	.roles {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.roles-lede {
		font-size: var(--t-md);
		line-height: 1.45;
		color: var(--ink2);
	}
	.roles-lede strong {
		color: var(--ink);
	}
	.roles-act {
		margin-top: auto;
		padding-top: var(--s-2);
	}
	.covered {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--s-2);
	}
	.covered li {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
		padding: var(--s-3);
		border-radius: var(--r-md);
		background: var(--okbg);
		color: var(--ink2);
		line-height: 1.25;
	}
	.covered-words {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.covered strong {
		display: block;
		color: var(--ink);
	}
	.ok-tick {
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		flex: none;
		border-radius: var(--r-pill);
		background: var(--ok);
		color: var(--sf);
	}

	/* ---------- News and verse ---------- */
	.news {
		display: grid;
		gap: var(--s-2);
		justify-items: start;
		padding: var(--s-4) var(--s-5);
	}
	.news p {
		line-height: 1.5;
	}
	.news-link {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		font-weight: 700;
		color: var(--acc);
	}
	.news-link :global(svg) {
		transition: transform var(--dur-2) var(--ease-out);
	}
	@media (hover: hover) {
		.news-link:hover :global(svg) {
			transform: translateX(3px);
		}
	}
	/* The verse is a quiet moment, not a card like the others: navy, serif, no header row. */
	.verse-card {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		padding: var(--s-6) var(--s-5);
		border-radius: var(--r-lg);
		background: var(--chrome);
		color: var(--side-ink-strong);
	}
	.verse-card h2 {
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--side-label);
	}
	.verse {
		margin: 0;
		display: grid;
		gap: var(--s-3);
	}
	.verse p {
		font-family: var(--serif);
		font-size: clamp(24px, 1.8vw, 30px);
		line-height: 1.3;
		text-wrap: balance;
	}
	.verse footer {
		font-weight: 600;
		color: var(--side-ink);
	}
	/* The NRSV notice must stay with the verse; it is a footnote, the one place text goes
	   below 16px (DESIGN.md "Type"). */
	.notice {
		margin-top: auto;
		padding-top: var(--s-3);
		border-top: 1px solid var(--side-line);
		font-size: 13px;
		line-height: 1.45;
		color: var(--side-label);
	}

	/* ---------- Story ---------- */
	.story {
		display: grid;
		gap: 0;
		border-radius: var(--r-lg);
		overflow: hidden;
		background: var(--sf);
		box-shadow: var(--e-1);
	}
	.story-photo {
		aspect-ratio: 3 / 2;
	}
	.story-photo :global(.photo),
	.story-photo :global(.ph) {
		border-radius: 0;
	}
	.story-body {
		display: grid;
		gap: var(--s-4);
		align-content: center;
		padding: var(--s-6) var(--s-5);
	}
	.story-h {
		font-family: var(--serif);
		font-weight: 600;
		font-size: var(--t-2xl);
		line-height: 1.15;
		text-wrap: balance;
	}
	.story-text {
		font-size: var(--t-md);
		line-height: 1.5;
		color: var(--ink2);
	}
	.story-rows {
		border-top: 1px solid var(--ln);
		border-bottom: 1px solid var(--ln);
	}

	/* ---------- The way in ---------- */
	.join {
		display: grid;
		gap: var(--s-6);
		padding: var(--s-6) var(--s-5);
		border-radius: var(--r-xl);
		background: var(--skybg);
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--sky) 28%, transparent);
	}
	.join-words {
		display: grid;
		gap: var(--s-4);
		align-content: start;
		min-width: 0;
	}
	.join h2 {
		font-family: var(--serif);
		font-weight: 600;
		font-size: clamp(32px, 3.4vw, 52px);
		line-height: 1.08;
		letter-spacing: -0.01em;
		text-wrap: balance;
	}
	.join-lede {
		max-width: 32rem;
		font-size: var(--t-md);
		line-height: 1.45;
		color: var(--ink2);
	}
	.facts {
		display: grid;
		gap: var(--s-4);
		margin: var(--s-2) 0 0;
		max-width: 32rem;
	}
	.facts div {
		padding-left: var(--s-4);
		border-left: 3px solid var(--sky);
	}
	.facts dt {
		font-weight: 700;
		color: var(--ink);
	}
	.facts dd {
		margin: 2px 0 0;
		line-height: 1.5;
		color: var(--ink2);
	}
	.join-form {
		padding: var(--s-5);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-2);
		min-width: 0;
	}

	@media (min-width: 640px) {
		.jobs {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (min-width: 1024px) {
		.hero {
			min-height: clamp(560px, calc(100dvh - var(--top-h) - 120px), 780px);
		}
		.hero-in {
			grid-template-columns: minmax(0, 1fr) minmax(0, 23rem);
			align-items: end;
			gap: var(--s-10);
			padding: 120px var(--public-pad) var(--s-10);
		}
		.join {
			grid-template-columns: minmax(0, 1fr) minmax(0, 30rem);
			gap: var(--s-12);
			padding: var(--s-12);
		}
		.join-form {
			padding: var(--s-8);
		}
		.story {
			grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
		}
		.story-photo {
			aspect-ratio: auto;
			min-height: 100%;
		}
		.story-body {
			padding: var(--s-10) var(--s-8);
		}
	}
	@media (min-width: 1280px) {
		.jobs {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
</style>
