<script lang="ts">
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import JoinPrompt from '#lib/components/public/JoinPrompt.svelte';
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
	import { coordinators, tryHref } from '#lib/content/involved.js';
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

<div class="page-wrap">
	<div class="dash">
		<!-- The first screen: the story and one action, this Sunday beside it. -->
		<section class="hero s-8 m-12" aria-labelledby="hero-h">
			<img
				class="hero-img"
				src={photoSrc(photos.hero, 1200)}
				srcset={photoSrcset(photos.hero)}
				sizes="(min-width: 1280px) 60vw, 100vw"
				alt={photos.hero.alt}
				width={photos.hero.width}
				height={photos.hero.height}
				fetchpriority="high"
			/>
			<div class="scrim" aria-hidden="true"></div>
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
		</section>

		<Card class="s-4 m-12" title={thisSunday.title} figure={thisSunday.date} figureTone="sky">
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
			<p class="passage">
				<strong>Sermon passage:</strong>
				{thisSunday.sermonPassage ?? 'shared by the office during the week'}
			</p>
			<div class="sun-act">
				{#if live && livestreamUrl}
					<Button href={livestreamUrl} variant="secondary" icon="play">Watch live</Button>
				{/if}
				<Button href="/this-sunday.ics" variant="quiet" icon="calendar">Add to calendar</Button>
			</div>
		</Card>

		<!-- The four jobs, edge to edge -->
		<section class="s-12 jobs-block" aria-labelledby="jobs-h">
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
									label={job.photoLabel}
									tone={job.key}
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
								<p class="job-meta">
									<Icon name="heart" size={18} />Nothing to know before you start
								</p>
							</div>
						</Card>
					</li>
				{/each}
			</ul>
		</section>

		<!-- Where we need people, what the team is up to, the verse -->
		<Card
			class="s-5 m-12"
			title="Where we need people"
			figure="next {OPEN_WEEKS} Sundays"
			link={{ href: '/get-involved', label: 'How to start' }}
		>
			{#if openTotal === 0}
				<p class="roles-lede">
					Every job is covered for the next few weeks. New people are still welcome: more hands
					means fewer Sundays each.
				</p>
			{/if}
			{#if roles.length}
				{#if busiest}
					<p class="roles-lede">
						We need the most help on <strong>{busiest.job}</strong>. One Sunday a month makes a real
						difference, and you would never be on your own.
					</p>
				{/if}
				<div class="roles">
					{#each roles as r (r.key)}
						<ProgressBar
							value={r.sundays}
							max={OPEN_WEEKS}
							label={r.job}
							unit="Sundays still need someone"
							tone={r.key}
							status={r.sundays === 0
								? 'Covered'
								: r.sundays === Math.max(...roles.map((x) => x.sundays))
									? 'Most needed'
									: 'Needed'}
							statusTone={r.sundays === 0 ? 'ok' : 'warn'}
						/>
					{/each}
				</div>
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

		<Card class="s-3 m-6" tone="tint" title="Verse of the day">
			<blockquote class="verse">
				<p>{verse.text}</p>
				<footer>{verse.reference}</footer>
			</blockquote>
			<p class="notice">{verse.notice}</p>
		</Card>

		<!-- The people, and something to watch at home -->
		<section class="story s-7 m-12" aria-labelledby="story-h" use:reveal>
			<div class="story-photo">
				<PhotoPlaceholder
					label="Photo: people chatting before a service"
					photo={photos.visitor}
					sizes="(min-width: 1280px) 25vw, (min-width: 1024px) 40vw, 100vw"
				/>
			</div>
			<div class="story-body">
				<p class="story-tags">
					<Badge tone="info">Coordinators</Badge>
					<Badge>Sound</Badge>
					<Badge>Screens</Badge>
					<Badge>Live stream</Badge>
				</p>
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

		<div class="s-12">
			<JoinPrompt />
		</div>
	</div>
</div>

<style>
	/* ---------- First screen ---------- */
	.hero {
		position: relative;
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		min-height: 480px;
		border-radius: var(--r-lg);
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
		object-position: 50% 35%;
		z-index: -2;
	}
	.scrim {
		position: absolute;
		inset: 0;
		z-index: -1;
		background: linear-gradient(
			180deg,
			color-mix(in srgb, var(--chrome) 0%, transparent) 18%,
			color-mix(in srgb, var(--chrome) 70%, transparent) 50%,
			color-mix(in srgb, var(--chrome) 96%, transparent) 100%
		);
	}
	.hero-body {
		display: grid;
		gap: var(--s-4);
		padding: var(--s-6) var(--s-5);
		max-width: 44rem;
	}
	h1 {
		font-family: var(--serif);
		font-weight: 600;
		font-size: var(--t-display);
		line-height: 1.08;
		letter-spacing: -0.01em;
		text-wrap: balance;
	}
	.hero-lede {
		font-size: var(--t-md);
		line-height: 1.5;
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
		background: var(--side-ink-strong);
		color: var(--chrome);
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

	.services {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-3);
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
		margin-top: auto;
	}

	/* ---------- Jobs ---------- */
	.jobs-block {
		display: grid;
		gap: var(--s-5);
		margin-top: var(--s-4);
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
	.verse {
		margin: 0;
		display: grid;
		gap: var(--s-2);
	}
	.verse p {
		font-family: var(--serif);
		font-size: var(--t-lg);
		line-height: 1.35;
		color: var(--ink);
	}
	.verse footer {
		font-weight: 600;
		color: var(--ink2);
	}
	.notice {
		font-size: var(--t-sm);
		line-height: 1.5;
		color: var(--ink3);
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
	.story-tags {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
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

	@media (min-width: 640px) {
		.jobs {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.hero-body {
			padding: var(--s-8);
		}
	}
	@media (min-width: 1024px) {
		.hero {
			min-height: 520px;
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
