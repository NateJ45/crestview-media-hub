<script lang="ts">
	// The playbook (docs/REFERENCE.md "Social desk", DESIGN.md "Social desk"): a reading page at a measure,
	// with a PageAside. Who we speak to, our voice (the habits, each with a
	// plain example) and the team's posting rules (the same list as on the week board), each a
	// titled card of divided rows. Our own words,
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

<svelte:head><title>Playbook · Social · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap">
	<PageHeader
		title="Playbook"
		lede="Who our posts are for, how they sound and the rules every post follows."
	>
		{#snippet actions()}
			{#if editLists}<EditThis href={editLists} label="Edit the playbook" />{/if}
		{/snippet}
	</PageHeader>

	<SocialTabs current="/my/social/playbook" canManage={data.canManage} />

	<PageAside label="About the playbook" measure="52rem">
		<div class="stack">
			<Card
				title="Who we speak to"
				titleId="pb-who"
				sem="social"
				pad="flush"
				figure={String(data.audiences.length)}
			>
				<ul class="rows" aria-labelledby="pb-who">
					{#each data.audiences as a (a.id)}
						<li>
							<strong>{a.title}</strong>
							{#if a.who}<span class="example">{a.who}</span>{/if}
							{#if a.need}<span class="need"><b>What they need:</b> {a.need}</span>{/if}
						</li>
					{/each}
				</ul>
			</Card>

			<Card
				title="Our voice"
				titleId="pb-voice"
				sem="social"
				pad="flush"
				figure={String(data.voice.length)}
			>
				<ul class="rows" aria-labelledby="pb-voice">
					{#each data.voice as v (v.id)}
						<li>
							<strong>{v.text}</strong>
							{#if v.example}<span class="example">{v.example}</span>{/if}
						</li>
					{/each}
				</ul>
			</Card>

			<Card
				title="Our posting rules"
				titleId="pb-rules"
				sem="social"
				pad="flush"
				figure={String(data.policy.length)}
			>
				<ul class="rows" aria-labelledby="pb-rules">
					{#each data.policy as r (r.id)}
						<li>
							<strong>{r.text}</strong>
							{#if r.why}<span class="example">{r.why}</span>{/if}
						</li>
					{/each}
				</ul>
			</Card>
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
			</Card>
		{/snippet}
	</PageAside>
</div>

<style>
	.need {
		font-size: var(--t-sm);
		line-height: var(--lh-body);
	}
	b {
		font-weight: var(--w-semi);
	}
	/* One rule a row, a hairline between, the card's own padding at each side. */
	.rows {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.rows li {
		display: grid;
		gap: var(--s-h);
		padding: var(--s-3) var(--card-pad);
	}
	.rows li + li {
		border-top: var(--ring-w-1) solid var(--ln);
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
	.note:last-child {
		margin-bottom: 0;
	}
</style>
