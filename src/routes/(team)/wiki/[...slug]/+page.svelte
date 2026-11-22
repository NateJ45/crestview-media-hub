<script lang="ts">
	// One guide: breadcrumb, title and summary, who and when, then the body, who to ask,
	// the guides under it, and previous / next in reading order.
	import { onDestroy } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import GuideBody from '#lib/components/wiki/WikiBody.svelte';
	import OnThisPage from '#lib/components/wiki/OnThisPage.svelte';
	import { wikiUi } from '#lib/components/wiki/wiki-ui.svelte.js';
	import { Badge, Button, Card, PageHeader } from '#lib/components/ui/index.js';
	import { editedLine } from '#lib/wiki/reader.js';
	import { AREAS, JOBS, areaLabel } from '#lib/wiki/types.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const p = $derived(data.page);
	const areaTone = $derived(AREAS.find((a) => a.id === p.area)?.tone ?? 'neutral');
	const jobs = $derived(JOBS.filter((j) => p.jobs.includes(j.id) && j.label !== areaLabel(p.area)));
	const headings = $derived(data.doc.headings.filter((h) => h.level <= 3));

	let tocOpen = $state(false);
	let copied = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;
	onDestroy(() => clearTimeout(timer));

	// A new guide: close the "On this page" list and forget the copied state.
	$effect(() => {
		void p.id;
		tocOpen = false;
		copied = false;
	});

	async function copyLink() {
		try {
			await navigator.clipboard.writeText(location.href.split('#')[0]);
		} catch {
			/* no clipboard: the address bar has it */
		}
		copied = true;
		clearTimeout(timer);
		timer = setTimeout(() => (copied = false), 2200);
	}
</script>

<svelte:head>
	<title>{p.title} · Guides · Crestview Media Team</title>
</svelte:head>

<div class="top">
	<nav class="crumbs" aria-label="Where you are">
		<ol>
			<li><a href="/wiki">Guides</a></li>
			{#each data.crumbs as c (c.id)}
				<li><a href="/wiki/{c.slug}">{c.title}</a></li>
			{/each}
		</ol>
	</nav>

	{#if data.archived}
		<p class="archived" role="note">
			<Icon name="info" size={22} />
			<span>
				<strong>This guide is archived.</strong> The team cannot see it. You can bring it back from the
				Guides page in the coordinator area.
			</span>
		</p>
	{/if}

	<PageHeader title={p.title} lede={p.summary || undefined}>
		{#snippet meta()}
			{#if p.area}<Badge tone={areaTone}>{areaLabel(p.area)}</Badge>{/if}
			{#each jobs as j (j.id)}<Badge tone={j.tone}>{j.label}</Badge>{/each}
		{/snippet}
	</PageHeader>

	<div class="acts">
		<Button variant="secondary" icon="link" onclick={copyLink}>
			{copied ? 'Link copied' : 'Copy link'}
		</Button>
		<Button variant="secondary" icon="print" onclick={() => window.print()}>Print</Button>
		{#if data.canEdit}
			<Button href="/admin/wiki/{p.id}" icon="edit">Edit this page</Button>
		{/if}
	</div>

	<p class="edited">{editedLine(p.updatedAt, p.updatedBy)}</p>

	<div class="mbar">
		<button type="button" class="mbtn all" onclick={() => (wikiUi.treeOpen = true)}>
			<Icon name="menu" size={22} />All guides
		</button>
		{#if headings.length > 1}
			<button
				type="button"
				class="mbtn"
				aria-expanded={tocOpen}
				aria-controls="toc-panel"
				onclick={() => (tocOpen = !tocOpen)}
			>
				<span class="chev" class:down={tocOpen}><Icon name="chevron" size={22} /></span>On this page
			</button>
		{/if}
	</div>
	{#if tocOpen}
		<div id="toc-panel" class="toc">
			<OnThisPage {headings} onpick={() => (tocOpen = false)} />
		</div>
	{/if}
</div>

<GuideBody doc={data.doc} pageKey={p.id} />

{#if p.ask}
	<Card tone="sky" pad="md" label="Who to ask">
		<p class="ask-h">Still stuck? Ask {p.ask}</p>
		<p class="ask-p">If this guide did not fix it, they will know what to do.</p>
		<div class="ask-acts"><Button variant="secondary" href="/team">See the team</Button></div>
	</Card>
{/if}

{#if data.children.length}
	<section class="kids" aria-labelledby="kids-h">
		<h2 id="kids-h" class="h2">In this section</h2>
		<ul class="grid">
			{#each data.children as c (c.id)}
				<li>
					<Card href="/wiki/{c.slug}" pad="md">
						<span class="k-title">{c.title}</span>
						{#if c.summary}<span class="k-sum">{c.summary}</span>{/if}
					</Card>
				</li>
			{/each}
		</ul>
	</section>
{/if}

{#if data.prev || data.next}
	<nav class="pn" aria-label="Previous and next guide">
		{#if data.prev}
			<Card href="/wiki/{data.prev.slug}" pad="md">
				<span class="pn-dir">
					<span class="flip"><Icon name="arrow-right" size={20} /></span>Previous
				</span>
				<span class="pn-title">{data.prev.title}</span>
			</Card>
		{:else}<span></span>{/if}
		{#if data.next}
			<Card href="/wiki/{data.next.slug}" pad="md">
				<span class="pn-dir end">Next<Icon name="arrow-right" size={20} /></span>
				<span class="pn-title end">{data.next.title}</span>
			</Card>
		{/if}
	</nav>
{/if}

<style>
	.top {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.crumbs ol {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 var(--s-1);
		font-size: var(--t-sm);
	}
	.crumbs li {
		display: flex;
		align-items: center;
	}
	.crumbs li + li::before {
		content: '/';
		color: var(--ink3);
		padding-right: var(--s-1);
	}
	.crumbs a {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		color: var(--acc);
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.archived {
		display: flex;
		gap: var(--s-3);
		align-items: flex-start;
		margin: 0;
		padding: var(--s-4) var(--s-5);
		border-radius: var(--r-md);
		background: var(--warnbg);
		box-shadow: inset 4px 0 0 var(--warn);
		color: var(--ink);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
	.edited {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.mbar {
		display: flex;
		gap: var(--s-3);
		margin-top: var(--s-2);
	}
	.mbtn {
		flex: 1 1 0;
		min-width: 0;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		padding: 0 var(--s-4);
		border: 0;
		border-radius: var(--r-pill);
		background: var(--sf);
		box-shadow: inset 0 0 0 2px var(--ln2);
		color: var(--acc);
		font: inherit;
		font-weight: 700;
		cursor: pointer;
	}
	.mbtn:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	.chev {
		display: flex;
		transition: transform var(--dur-2) var(--ease-out);
	}
	.chev.down {
		transform: rotate(90deg);
	}
	.toc {
		padding: var(--s-2) 0;
		border-radius: var(--r-md);
		background: var(--sf);
		box-shadow: var(--e-1);
	}
	@media (min-width: 640px) {
		.mbtn {
			flex: 0 0 auto;
			min-width: 14rem;
		}
	}
	@media (min-width: 1024px) {
		.all {
			display: none;
		}
	}
	@media (min-width: 1280px) {
		.mbar,
		.toc {
			display: none;
		}
	}
	.ask-h {
		font-size: var(--t-md);
		font-weight: 700;
		margin: 0;
	}
	.ask-p {
		margin: 0;
		color: var(--ink2);
	}
	.ask-acts {
		display: flex;
	}
	.h2 {
		font-size: var(--t-lg);
		font-weight: 700;
		margin: 0 0 var(--s-3);
	}
	.grid {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
		gap: var(--s-4);
	}
	.k-title {
		font-weight: 700;
		font-size: var(--t-md);
		line-height: 1.3;
		color: var(--ink);
	}
	.k-sum {
		color: var(--ink2);
		line-height: 1.45;
	}
	.pn {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-4);
	}
	@media (min-width: 640px) {
		.pn {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.pn > :global(a:only-child) {
			grid-column: 2;
		}
	}
	.pn-dir {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-sm);
		font-weight: 700;
		color: var(--acc);
	}
	.pn-dir.end,
	.pn-title.end {
		justify-content: flex-end;
		text-align: right;
	}
	.pn-title {
		font-size: var(--t-md);
		font-weight: 700;
		line-height: 1.3;
		color: var(--ink);
	}
	.flip {
		display: inline-flex;
		transform: scaleX(-1);
	}

	@media print {
		.crumbs,
		.mbar,
		.toc,
		.pn,
		.kids,
		.acts {
			display: none;
		}
	}
</style>
