<script lang="ts">
	// The privacy page as a reader sees it: the heading, when it last changed, then the words
	// (PrivacyBody). /privacy draws it as a page; the editor's preview draws it `inset` (no page
	// padding, no date). Spacing is the --pub-* scale only (DESIGN.md "Privacy page").
	import type { Snippet } from 'svelte';
	import { privacyDate } from '#lib/privacy.js';
	import PrivacyBody from './PrivacyBody.svelte';

	let {
		title,
		body,
		updatedAt = null,
		inset = false,
		extra
	}: {
		title: string;
		body: string;
		updatedAt?: string | null;
		inset?: boolean;
		/** Under the date, for "Edit" on the public page. */
		extra?: Snippet;
	} = $props();
</script>

<article class="privacy" class:inset>
	<header class="head">
		<h1>{title}</h1>
		{#if updatedAt}
			<p class="when">
				Last changed <time datetime={updatedAt}>{privacyDate(updatedAt)}</time>
			</p>
		{/if}
		{@render extra?.()}
	</header>
	<PrivacyBody {body} />
</article>

<style>
	.privacy {
		display: grid;
		gap: var(--pub-stack-2);
		width: 100%;
		max-width: var(--pub-max);
		margin-inline: auto;
		padding: calc(var(--topline-h) + var(--pub-section-tight)) var(--pub-gutter)
			max(var(--pub-section), var(--dock-clear));
		color: var(--pub-ink);
	}
	.inset {
		padding: 0;
		gap: var(--pub-stack-1);
	}
	.head {
		display: grid;
		gap: var(--pub-stack-1);
		max-width: 40rem;
	}
	.head > :global(*) {
		margin: 0;
	}
	h1 {
		font-size: var(--pub-display-2);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		text-wrap: balance;
	}
	.inset h1 {
		font-size: var(--t-2xl);
	}
	.when {
		color: var(--pub-quiet);
		font-size: var(--t-sm);
	}
</style>
