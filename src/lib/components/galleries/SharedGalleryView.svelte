<script lang="ts">
	// A shared gallery for someone outside the hub: the name, the note, the pictures in even rows
	// with a lightbox, and Download all. No navigation into the hub, no account. It carries the
	// public look (the page's paper, the `--pub-*` spacing, a large quiet title), never the
	// signed-in console: a small line says whose pictures these are, the title leads, one
	// button does the one job.
	import Icon from '#lib/components/Icon.svelte';
	import GalleryGrid from '#lib/components/galleries/GalleryGrid.svelte';

	type Props = { data: import('../../../routes/(public)/gs/[token]/$types.js').PageData };
	let { data }: Props = $props();
	const base = $derived(`/gs/${data.token}/download`);
	const n = $derived(data.pics.length);
</script>

<svelte:head>
	<title>{data.title}</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<main class="share">
	<header>
		<p class="kicker">Shared pictures</p>
		<h1>{data.title}</h1>
		{#if data.note}<p class="note">{data.note}</p>{/if}
		{#if n}
			<div class="act">
				<a class="dl" href={base}>
					<Icon name="download" size={18} stroke={2.2} />
					Download all ({n})
				</a>
				<span class="quiet">
					{n === 1 ? 'One picture' : `${n} pictures`}, cleared for you to use. Press one to see it
					large.
				</span>
			</div>
		{/if}
	</header>
	{#if n}
		<GalleryGrid pics={data.pics} downloadBase={base} />
	{:else}
		<div class="none">
			<Icon name="image" size={28} />
			<p><strong>There are no pictures in this gallery right now.</strong></p>
			<p class="quiet">
				Ask the person who sent you the link. They can add pictures or send a new one.
			</p>
		</div>
	{/if}
</main>

<style>
	.share {
		display: grid;
		gap: var(--pub-stack-2);
		width: 100%;
		max-width: var(--pub-max);
		margin: 0 auto;
		min-width: 0;
		/* Clear the fixed corners at the top, as the /go pages do. */
		padding: calc(var(--topline-h) + var(--pub-section-tight)) var(--pub-gutter)
			var(--pub-section-tight);
	}
	header {
		display: grid;
		gap: var(--pub-stack-1);
		justify-items: start;
		padding-bottom: var(--pub-stack-2);
		border-bottom: var(--ring-w-1) solid var(--pub-rule);
	}
	.kicker {
		margin: 0;
		color: var(--pub-quiet);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	h1 {
		margin: 0;
		font-size: var(--pub-statement);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-tight);
		line-height: var(--lh-head);
		overflow-wrap: anywhere;
	}
	.note {
		margin: 0;
		max-width: 60ch;
		color: var(--pub-ink);
		font-size: var(--pub-lede);
	}
	.act {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3) var(--s-4);
		margin-top: var(--s-2);
	}
	.dl {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		padding: 0 var(--s-5);
		border-radius: var(--r-pill);
		background: var(--pub-ink);
		color: var(--pub-paper);
		font-weight: var(--w-semi);
		text-decoration: none;
		transition: opacity var(--dur-1) var(--ease-out);
	}
	.dl:hover {
		opacity: 0.88;
	}
	.dl:focus-visible {
		outline: var(--ring-w-2) solid var(--ring);
		outline-offset: var(--ring-w-2);
	}
	.quiet {
		margin: 0;
		color: var(--pub-quiet);
		font-size: var(--t-sm);
	}
	.none {
		display: grid;
		justify-items: center;
		gap: var(--s-2);
		padding: var(--pub-section-tight) var(--pub-card-pad);
		border-radius: var(--r-lg);
		background: var(--pub-tint);
		color: var(--pub-ink);
		text-align: center;
	}
	.none p {
		margin: 0;
		max-width: 46ch;
	}
	@media (prefers-reduced-motion: reduce) {
		.dl {
			transition: none;
		}
	}
</style>
