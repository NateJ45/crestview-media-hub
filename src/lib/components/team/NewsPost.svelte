<script lang="ts">
	// One Team news post, drawn on /my/news/<slug> (DESIGN.md "Team news page"): a reading column (--t-read, --lh-read),
	// the title, the audience chip, the day and "From <first name>", the body drawn by BlockBody
	// (never {@html}), a back link to Team news and the post before and after it by date.
	import { BackLink, Badge } from '#lib/components/ui/index.js';
	import EditThis from '#lib/components/content/EditThis.svelte';
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import NewsThumb from '#lib/components/team/NewsThumb.svelte';
	import { BlockBody } from '#lib/editor/index.js';
	import { canEditNewsFor } from '#lib/worship-access.js';
	import { audienceShort, audienceTone } from '#lib/news-view.js';
	import type { ParsedDoc } from '#lib/editor/index.js';
	import type { Audience } from '#lib/announcements.js';

	type Link = { slug: string; title: string } | null;
	let {
		post,
		newer,
		older,
		base = '/my/news',
		listLabel = 'Team news',
		canEdit
	}: {
		post: {
			slug: string;
			title: string;
			doc: ParsedDoc;
			cover: { src: string; alt: string } | null;
			minutes?: string;
			audience: Audience;
			pinned: boolean;
			publishedAt: string;
			by: string;
		};
		newer: Link;
		older: Link;
		base?: string;
		listLabel?: string;
		/** Whether to offer "Edit this"; when omitted it is read from the signed-in roles. */
		canEdit?: boolean;
	} = $props();
	const day = $derived(
		new Date(post.publishedAt).toLocaleDateString('en-US', {
			weekday: 'long',
			month: 'long',
			day: 'numeric',
			year: 'numeric',
			timeZone: 'America/New_York'
		})
	);
</script>

<article class="post">
	<BackLink href={base} label={listLabel} />
	<NewsThumb cover={post.cover} audience={post.audience} minutes={post.minutes} banner />
	<header>
		<p class="facts">
			<Badge tone={audienceTone(post.audience)}>{audienceShort(post.audience)}</Badge>
			{#if post.pinned}<span class="pin">
					<Icon name="pushpin" size={14} stroke={2.2} />Pinned
				</span>{/if}
			<time datetime={post.publishedAt}>{day}</time>
			<span>From {post.by}</span>
			{#if canEdit ?? canEditNewsFor(page.data.myRoles, post.audience)}
				<EditThis href="/admin/news/{post.slug}" />
			{/if}
		</p>
		<h1>{post.title}</h1>
	</header>
	<div class="words">
		<BlockBody doc={post.doc} interactive={false} />
	</div>
	{#if newer || older}
		<nav class="more" aria-label="More team news">
			{#if older}
				<a class="step" href="{base}/{older.slug}" data-sveltekit-preload-data="off">
					<span class="dir">Older</span>
					<span class="tt">{older.title}</span>
				</a>
			{/if}
			{#if newer}
				<a class="step next" href="{base}/{newer.slug}" data-sveltekit-preload-data="off">
					<span class="dir">Newer</span>
					<span class="tt">{newer.title}</span>
				</a>
			{/if}
		</nav>
	{/if}
</article>

<style>
	.post {
		display: grid;
		gap: var(--s-4);
		width: 100%;
		max-width: var(--measure-read);
		margin-inline: auto;
	}
	header {
		display: grid;
		gap: var(--s-2);
	}
	.facts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		margin: 0;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.pin {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	h1 {
		margin: 0;
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-tight);
		overflow-wrap: anywhere;
	}
	.words {
		font-size: var(--t-read);
		line-height: var(--lh-read);
		overflow-wrap: anywhere;
	}
	.more {
		display: grid;
		gap: var(--s-3);
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
		padding-top: var(--s-4);
		border-top: 1px solid var(--ln);
	}
	.step {
		display: grid;
		gap: var(--s-h);
		min-height: var(--tap);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--ring);
		color: inherit;
		text-decoration: none;
		transition: box-shadow var(--dur-2) var(--ease-out);
	}
	.step:hover {
		box-shadow: var(--ring-acc);
	}
	.step:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.next {
		text-align: end;
	}
	.dir {
		color: var(--ink3);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.tt {
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
		overflow-wrap: anywhere;
	}
</style>
