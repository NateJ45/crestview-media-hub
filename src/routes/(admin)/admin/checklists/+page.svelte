<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const tone: Record<string, string> = {
		Sound: 'sound',
		ProPresenter: 'pp',
		Stream: 'stream',
		Camera: 'cam'
	};
	const services = $derived([...new Set(data.checklists.map((c) => c.service))]);
</script>

<div class="page-wrap">
	{#if data.checklists.length === 0}
		<section class="adm-card"><p>The Checklists tab is empty in the rota copy.</p></section>
	{/if}
	{#each services as svc (svc)}
		<h2 class="svc-head">{svc}</h2>
		<div class="adm-grid three">
			{#each data.checklists.filter((c) => c.service === svc) as c (c.role)}
				<section class="adm-card">
					<h3><span class="job {tone[c.role] ?? ''}">{c.role}</span></h3>
					{#if c.minutes}<p class="adm-muted">Start {c.minutes} minutes before</p>{/if}
					<ol>
						{#each c.steps as step, i (i)}
							<li>{step}</li>
						{/each}
					</ol>
					{#if c.link}<a href={c.link} rel="noopener">Open the guide</a>{/if}
				</section>
			{/each}
		</div>
	{/each}
</div>

<style>
	.svc-head {
		font-family: var(--serif);
		font-size: 24px;
		margin: 8px 0 14px;
	}
	.svc-head:not(:first-child) {
		margin-top: 28px;
	}
	ol {
		margin: 0;
		padding-left: 1.3em;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
</style>
