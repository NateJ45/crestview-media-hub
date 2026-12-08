<script lang="ts">
	// Every hub email in two frames: desktop and phone width. Dev only.
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Emails · dev</title></svelte:head>

<main class="gallery">
	<h1>Hub emails</h1>
	<p>
		Placeholder data. Switch the system theme to see dark mode. Plain text: add <code>
			?text=1
		</code>.
	</p>
	{#each data.kinds as k (k.kind)}
		<section>
			<h2><a href="/dev/emails/{k.kind}">{k.words}</a></h2>
			<div class="frames">
				<iframe title="{k.words}, desktop" src="/dev/emails/{k.kind}" width="680" height="900"
				></iframe>
				<iframe title="{k.words}, phone" src="/dev/emails/{k.kind}" width="375" height="900"
				></iframe>
			</div>
		</section>
	{/each}
</main>

<style>
	.gallery {
		padding: var(--s-6);
	}
	.frames {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-4);
	}
	iframe {
		border: 1px solid var(--line);
		border-radius: var(--r-md);
		background: var(--bg);
	}
</style>
