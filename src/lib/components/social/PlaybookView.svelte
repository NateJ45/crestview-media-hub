<script lang="ts">
	// The playbook (docs/REFERENCE.md "Social desk", DESIGN.md "Social desk"): a reading page at a measure,
	// with a PageAside. Who we speak to (one card each), our voice (the habits, each with a plain
	// example) and the team's posting rules (the same list as on the week board). Our own words,
	// kept in the social lists so coordinators can change them.
	import { page } from '$app/state';
	import EditThis from '#lib/components/content/EditThis.svelte';
	import SocialTabs from '#lib/components/social/SocialTabs.svelte';
	import { Card, PageAside, PageHeader } from '#lib/components/ui/index.js';
	import { editLinkFor } from '#lib/content-registry.js';
	import type { PageData } from '../../../routes/(team)/my/social/playbook/$types';

	let { data }: { data: PageData } = $props();
	const editLists = $derived(editLinkFor('social', page.data.myRoles));
</script>

<svelte:head><title>Playbook · Social · Crestview Media Team</title></svelte:head>

<div class="page-wrap">
	<PageHeader
		title="Playbook"
		lede="Who our posts are for, how they sound and the rules every post follows."
	/>

	<SocialTabs current="/my/social/playbook" canManage={data.canManage} />

	<PageAside label="About the playbook" measure="52rem">
		<div class="stack">
			<section aria-labelledby="pb-who">
				<h2 id="pb-who">Who we speak to</h2>
				<ul class="cards">
					{#each data.audiences as a (a.id)}
						<li>
							<Card as="article" sem="social" class="aud">
								<h3>{a.title}</h3>
								{#if a.who}<p class="who">{a.who}</p>{/if}
								{#if a.need}
									<p class="need"><strong>What they need:</strong> {a.need}</p>
								{/if}
							</Card>
						</li>
					{/each}
				</ul>
			</section>

			<section aria-labelledby="pb-voice">
				<h2 id="pb-voice">Our voice</h2>
				<ul class="voice">
					{#each data.voice as v (v.id)}
						<li>
							<strong>{v.text}</strong>
							{#if v.example}<span class="example">{v.example}</span>{/if}
						</li>
					{/each}
				</ul>
			</section>

			<section aria-labelledby="pb-rules">
				<h2 id="pb-rules">Our posting rules</h2>
				<ul class="voice">
					{#each data.policy as r (r.id)}
						<li>
							<strong>{r.text}</strong>
							{#if r.why}<span class="example">{r.why}</span>{/if}
						</li>
					{/each}
				</ul>
			</section>
		</div>

		{#snippet aside()}
			<Card title="About this page" sem="social">
				<p class="note">
					Our own words, kept short. When a post feels hard to write, come back here: who is it for,
					and does it sound like us?
				</p>
				<p class="note">
					Posts are made in the <a href="/my/social/formats">format library</a> and planned on the
					<a href="/my/social">week board</a>.
				</p>
				{#if editLists}<EditThis href={editLists} label="Edit the playbook" />{/if}
			</Card>
		{/snippet}
	</PageAside>
</div>

<style>
	h2 {
		margin: 0 0 var(--s-3);
		font-size: var(--t-lg);
	}
	h3 {
		margin: 0;
		font-size: var(--t-base);
	}
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
		gap: var(--s-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.cards > li {
		display: flex;
		min-width: 0;
	}
	:global(.aud) {
		display: grid;
		gap: var(--s-2);
		align-content: start;
		width: 100%;
	}
	.who,
	.need {
		margin: 0;
		line-height: var(--lh-body);
	}
	.who {
		color: var(--ink2);
	}
	.voice {
		display: grid;
		gap: var(--s-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.voice li {
		display: grid;
		gap: var(--s-h);
	}
	.example {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.note {
		margin: 0 0 var(--s-3);
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
	}
</style>
