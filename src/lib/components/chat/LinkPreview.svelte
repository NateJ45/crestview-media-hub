<script lang="ts">
	// A link's card under a message (build A2, DESIGN.md "Link previews"). The site, the title, a short
	// description and the hub's own copy of the page's picture, all stored when the message was sent
	// (nothing is fetched while reading). A YouTube or Vimeo link shows a play button over its
	// picture; pressing it swaps in that site's own player (CSP `frame-src`), so nothing outside the
	// hub loads until someone asks. A hub link reads "In the hub" with the place's name, drawn only
	// for readers who can open it. The writer can take the card off with the small X.
	import { playerUrl, type PreviewView } from '#lib/chat-preview.js';
	import Icon from '../Icon.svelte';

	let { preview, onremove }: { preview: PreviewView; onremove?: () => void } = $props();

	let playing = $state(false);
</script>

{#if preview.kind === 'hub'}
	<div class="card hub">
		<a class="hub-link" href={preview.path}>
			<span class="ic" aria-hidden="true"><Icon name="link" size={16} /></span>
			<span class="words">
				<span class="site">In the hub</span>
				<span class="title">{preview.title}</span>
			</span>
			<Icon name="chevron" size={16} />
		</a>
		{#if preview.mayRemove && onremove}
			<button type="button" class="x" aria-label="Remove the link card" onclick={onremove}>
				<Icon name="close" size={12} stroke={2.6} />
			</button>
		{/if}
	</div>
{:else}
	<div class="card" class:video={!!preview.video}>
		{#if preview.video && playing}
			<div class="frame">
				<iframe
					src={playerUrl(preview.video)}
					title={preview.title || 'Video'}
					allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
					allowfullscreen
					referrerpolicy="strict-origin-when-cross-origin"
				></iframe>
			</div>
		{:else if preview.thumb || preview.video}
			{#if preview.video}
				<button
					type="button"
					class="thumb play"
					aria-label="Play {preview.title || 'the video'} here"
					onclick={() => (playing = true)}
				>
					{#if preview.thumb}<img src={preview.thumb} alt="" loading="lazy" decoding="async" />{/if}
					<span class="go" aria-hidden="true"><Icon name="play" size={22} stroke={2.4} /></span>
				</button>
			{:else}
				<a
					class="thumb"
					href={preview.url}
					target="_blank"
					rel="noopener noreferrer"
					tabindex="-1"
					aria-hidden="true"
				>
					<img src={preview.thumb} alt="" loading="lazy" decoding="async" />
				</a>
			{/if}
		{/if}
		<a class="text" href={preview.url} target="_blank" rel="noopener noreferrer">
			{#if preview.site}<span class="site">{preview.site}</span>{/if}
			{#if preview.title}<span class="title">{preview.title}</span>{/if}
			{#if preview.description}<span class="desc">{preview.description}</span>{/if}
		</a>
		{#if preview.mayRemove && onremove}
			<button type="button" class="x" aria-label="Remove the link card" onclick={onremove}>
				<Icon name="close" size={12} stroke={2.6} />
			</button>
		{/if}
	</div>
{/if}

<style>
	.card {
		position: relative;
		display: grid;
		width: min(100%, calc(var(--s-16) * 6));
		margin-block: var(--s-1);
		overflow: hidden;
		border-radius: var(--r-sm);
		background: var(--card);
		box-shadow: var(--ring);
		border-inline-start: var(--ring-w-2) solid var(--acc);
	}
	.thumb {
		position: relative;
		display: block;
		aspect-ratio: 1.91 / 1;
		padding: 0;
		border: 0;
		background: var(--sf2);
	}
	.thumb img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.play {
		cursor: pointer;
	}
	.go {
		position: absolute;
		inset: 0;
		margin: auto;
		display: grid;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		border-radius: var(--r-pill);
		background: color-mix(in srgb, var(--black) 70%, transparent);
		color: var(--white);
		transition: transform var(--dur-1) var(--ease-out);
	}
	.play:hover .go {
		transform: scale(1.06); /* raw-ok: a hover nudge on the play button */
	}
	.frame {
		aspect-ratio: 16 / 9;
		background: var(--black);
	}
	.frame iframe {
		display: block;
		width: 100%;
		height: 100%;
		border: 0;
	}
	.text {
		display: grid;
		gap: var(--s-h);
		padding: var(--s-2) var(--s-3);
		padding-inline-end: var(--s-8);
		color: var(--ink);
		text-decoration: none;
	}
	.site {
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.title {
		color: var(--acc);
		font-weight: var(--w-semi);
		line-height: var(--lh-tight);
	}
	.text:hover .title {
		text-decoration: underline;
	}
	.desc {
		display: -webkit-box;
		overflow: hidden;
		color: var(--ink2);
		font-size: var(--t-sm);
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}
	.hub-link {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--input-h);
		padding: var(--s-2) var(--s-8) var(--s-2) var(--s-3);
		color: var(--ink);
		text-decoration: none;
	}
	.hub-link .words {
		display: grid;
		flex: 1;
	}
	.ic {
		display: grid;
		place-items: center;
		width: var(--icon-btn);
		height: var(--icon-btn);
		border-radius: var(--r-pill);
		background: var(--accbg);
		color: var(--acc);
	}
	.x {
		position: absolute;
		inset-block-start: var(--s-1);
		inset-inline-end: var(--s-1);
		display: grid;
		place-items: center;
		width: var(--icon-btn);
		height: var(--icon-btn);
		border: 0;
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--ink);
		box-shadow: var(--ring);
		cursor: pointer;
	}
	.play:focus-visible,
	.text:focus-visible,
	.hub-link:focus-visible,
	.x:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: -3px; /* raw-ok: inside the clipped card */
	}
	@media (prefers-reduced-motion: reduce) {
		.go {
			transition: none;
		}
		.play:hover .go {
			transform: none;
		}
	}
</style>
