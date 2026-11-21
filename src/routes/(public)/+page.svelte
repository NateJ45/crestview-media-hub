<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import { livestreamUrl, news, streamedService, thisSunday, verse } from '#lib/content/hub.js';

	import { photoSrc, photoSrcset, photos } from '#lib/content/photos.js';

	const live = streamedService(thisSunday.services);
</script>

<svelte:head>
	<title>Crestview Media Team</title>
	<meta
		name="description"
		content="What the Crestview Media Team does, this Sunday's services, and how to join in."
	/>
</svelte:head>

<!-- Phones: one column, hero full-bleed. From 1024px: a dashboard grid that
     uses the whole width (hero big on the left, verse and news beside it,
     section tiles in a row below). -->
<div class="dash">
	<section class="hero" aria-labelledby="sun-h">
		<img
			class="photo"
			src={photoSrc(photos.hero, 1200)}
			srcset={photoSrcset(photos.hero)}
			sizes="(min-width: 1024px) 60vw, 100vw"
			alt={photos.hero.alt}
			width={photos.hero.width}
			height={photos.hero.height}
			fetchpriority="high"
		/>
		<div class="fade" aria-hidden="true"></div>
		<div class="hero-body">
			<div class="titles">
				<h1 id="sun-h">{thisSunday.title}</h1>
				<p class="date">{thisSunday.date}</p>
			</div>
			<ul class="services">
				{#each thisSunday.services as s (s.name)}
					<li>
						<span class="dot" class:trad={s.name === 'Traditional'} aria-hidden="true"></span>
						<span class="svc">{s.name}</span>
						<span class="when">{s.time} · {s.room}</span>
					</li>
				{/each}
			</ul>
			<p class="passage">
				Sermon passage: {thisSunday.sermonPassage ?? 'shared by the office during the week'}
			</p>
			<div class="actions">
				{#if live && livestreamUrl}
					<a href={livestreamUrl} class="tap btn primary">
						<Icon name="play" size={20} />Watch at {live.time}
					</a>
				{/if}
				<a
					href="/this-sunday.ics"
					class="tap btn"
					class:primary={!livestreamUrl}
					class:ghost={livestreamUrl}
				>
					Add to calendar
				</a>
			</div>
		</div>
	</section>

	<section class="card verse" aria-labelledby="v-h">
		<h2 id="v-h">Verse of the day</h2>
		<blockquote>
			<p>{verse.text}</p>
			<footer>{verse.reference}</footer>
		</blockquote>
		<p class="notice">{verse.notice}</p>
	</section>

	<section class="card news" aria-labelledby="up-h">
		<h2 id="up-h">What the team is up to</h2>
		<ul>
			{#each news as item (item.when)}
				<li>
					<span class="news-when" style:color="var(--{item.tone})">{item.when}</span>
					<span class="news-text">{item.text}</span>
					{#if item.link}
						<a href={item.link.href} class="news-link" style:color="var(--{item.tone})">
							{item.link.label}
						</a>
					{/if}
				</li>
			{/each}
		</ul>
	</section>

	<section class="more" aria-labelledby="ex-h">
		<h2 id="ex-h">Find out more</h2>
		<div class="tiles">
			<a href="/jobs" class="tap row card">
				<span class="row-text">
					<span class="row-title">Meet the jobs</span>
					<span class="swatches" aria-hidden="true">
						<span style:background="var(--soundsolid)"></span>
						<span style:background="var(--ppsolid)"></span>
						<span style:background="var(--streamsolid)"></span>
						<span style:background="var(--camsolid)"></span>
					</span>
					<span class="row-sub">Sound, ProPresenter, Stream and Camera</span>
				</span>
				<Icon name="chevron" />
			</a>
			<a href="/sunday" class="tap row card">
				<span class="row-text">
					<span class="row-title">How a Sunday comes together</span>
					<span class="row-sub">From Tuesday's slides to the livestream</span>
				</span>
				<Icon name="chevron" />
			</a>
			<a href="/get-involved" class="tap row navy">
				<span class="row-text">
					<span class="row-title">Get involved</span>
					<span class="row-sub">Start with one Sunday in the booth</span>
				</span>
				<Icon name="chevron" />
			</a>
		</div>
	</section>
</div>

<style>
	.dash {
		display: flex;
		flex-direction: column;
		gap: 16px;
		padding-bottom: 28px;
	}
	.dash > :not(.hero) {
		margin: 0 14px;
	}
	.dash > .verse {
		margin-top: 4px;
	}

	.hero {
		position: relative;
		min-height: 580px;
		overflow: hidden;
		background: #123462;
		color: #ffffff;
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
	}
	.photo {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: 50% 35%;
	}
	.fade {
		position: absolute;
		inset: 0;
		background: linear-gradient(
			180deg,
			rgba(2, 20, 56, 0) 22%,
			rgba(2, 20, 56, 0.72) 52%,
			rgba(2, 20, 56, 0.96) 100%
		);
	}
	.hero-body {
		position: relative;
		width: 100%;
		padding: 0 20px 24px;
		display: flex;
		flex-direction: column;
		gap: 18px;
		animation: focus-in 700ms var(--ease-out) 150ms both;
	}
	@keyframes focus-in {
		from {
			opacity: 0.35;
			filter: blur(8px);
			transform: translateY(10px);
		}
	}
	.titles {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	h1 {
		font-family: var(--serif);
		font-size: clamp(36px, 3.4vw, 52px);
		line-height: 1.15;
		letter-spacing: -0.01em;
	}
	.date {
		font-family: var(--serif);
		font-size: 17px;
		font-weight: 700;
		color: #e4ebf6;
	}
	.services {
		list-style: none;
		margin: 0;
		padding: 0;
		max-width: 640px;
	}
	.services li {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 4px 12px;
		padding: 12px 0;
		border-top: 1px solid rgba(255, 255, 255, 0.14);
	}
	.services li:last-child {
		border-bottom: 1px solid rgba(255, 255, 255, 0.14);
	}
	.dot {
		width: 12px;
		height: 12px;
		border-radius: 999px;
		background: #9fd3f7;
		flex-shrink: 0;
	}
	.dot.trad {
		background: #ffffff;
		box-shadow: 0 0 0 2px #6e8bc0;
	}
	.svc {
		flex: 1;
		font-weight: 700;
	}
	.when {
		font-size: 17px;
		color: #e4ebf6;
	}
	.passage {
		font-size: 17px;
		color: #e4ebf6;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		max-width: 640px;
	}
	.btn {
		flex: 1 1 150px;
		min-height: 54px;
		border-radius: 999px;
		font-size: 17px;
		font-weight: 700;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		text-decoration: none;
	}
	.primary {
		background: #ffffff;
		color: #032868;
	}
	.ghost {
		border: 2px solid rgba(255, 255, 255, 0.55);
		color: #ffffff;
		font-weight: 600;
	}
	.hero a:focus-visible {
		outline-color: #ffffff;
	}

	.card {
		background: var(--sf);
		border-radius: 18px;
		box-shadow: var(--shadow);
	}
	.verse {
		padding: 18px 20px 20px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.verse h2 {
		font-size: 17px;
		font-weight: 700;
		color: var(--ink3);
	}
	blockquote {
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	blockquote p {
		font-size: 21px;
		line-height: 1.45;
		font-weight: 500;
		text-wrap: pretty;
	}
	.notice {
		font-size: 14px;
		line-height: 1.45;
		color: var(--ink3);
		padding-top: 10px;
		border-top: 1px solid var(--ln);
	}
	blockquote footer {
		font-size: 16px;
		color: var(--ink3);
	}
	.news {
		padding: 20px 20px 8px;
	}
	.news h2,
	.more h2 {
		font-family: var(--serif);
		font-size: 22px;
		line-height: 1.3;
	}
	.news ul {
		list-style: none;
		margin: 6px 0 0;
		padding: 0;
	}
	.news li {
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding: 14px 0;
		border-bottom: 1px solid var(--ln);
	}
	.news li:last-child {
		border-bottom: 0;
	}
	.news-when {
		font-family: var(--serif);
		font-size: 15px;
		font-weight: 700;
	}
	.news-text {
		line-height: 1.45;
	}
	.news-link {
		font-size: 17px;
		font-weight: 700;
		min-height: 44px;
		display: flex;
		align-items: center;
	}
	.more {
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding-top: 8px;
	}
	.more h2 {
		margin: 0 6px;
	}
	.tiles {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.row {
		min-height: 76px;
		padding: 14px 16px 14px 20px;
		display: flex;
		align-items: center;
		gap: 14px;
		text-decoration: none;
		color: var(--ink);
	}
	.row :global(svg) {
		color: var(--ink3);
		flex-shrink: 0;
	}
	.navy {
		background: var(--band);
		border-radius: 18px;
		color: #ffffff;
	}
	.navy :global(svg),
	.navy .row-sub {
		color: #d2dceb;
	}
	.row-text {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.row-title {
		font-size: 19px;
		font-weight: 700;
	}
	.row-sub {
		font-size: 16px;
		color: var(--ink3);
	}
	.swatches {
		display: flex;
		gap: 6px;
	}
	.swatches span {
		width: 26px;
		height: 6px;
		border-radius: 999px;
	}

	/* Dashboard from 1024px: the page fills the width beside the sidebar. */
	@media (min-width: 1024px) {
		.dash {
			display: grid;
			grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
			grid-template-areas:
				'hero verse'
				'hero news'
				'more more';
			grid-template-rows: auto 1fr auto;
			gap: 20px;
			max-width: var(--page-max);
			margin: 0 auto;
			padding: 24px var(--gutter) 40px;
		}
		.dash > :not(.hero),
		.dash > .verse {
			margin: 0;
		}
		.hero {
			grid-area: hero;
			border-radius: 22px;
			min-height: 640px;
		}
		.hero-body {
			padding: 0 36px 32px;
		}
		.verse {
			grid-area: verse;
		}
		.news {
			grid-area: news;
		}
		.more {
			grid-area: more;
			padding-top: 4px;
		}
		.tiles {
			display: grid;
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: 20px;
		}
		.row {
			min-height: 96px;
		}
	}
	/* Very wide: news gets its own column. */
	@media (min-width: 1700px) {
		.dash {
			grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr);
			grid-template-areas:
				'hero verse news'
				'more more more';
			grid-template-rows: auto auto;
		}
		.verse {
			align-self: start;
		}
	}
</style>
