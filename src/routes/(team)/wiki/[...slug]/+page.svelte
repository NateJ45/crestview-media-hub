<script lang="ts">
	// One guide (2026-11-22 polish): content first. A slim row with the breadcrumb and quiet
	// tools (folded into "More" on phones), the section's cover band and icon, the title, the
	// summary and one meta line; then the body, "Did this guide help?", the guides under it,
	// and previous / next in reading order.
	import { onDestroy } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import GuideBody from '#lib/editor/BlockBody.svelte';
	import SectionIcon from '#lib/components/wiki/SectionIcon.svelte';
	import { openSearch } from '#lib/components/wiki/search-state.svelte.js';
	import OnThisPage from '#lib/components/wiki/OnThisPage.svelte';
	import { Badge, Button, Card, PageAside } from '#lib/components/ui/index.js';
	import { contentsOf, worthContents } from '#lib/page-aside.js';
	import { editedLine } from '#lib/wiki/reader.js';
	import { isJobSection, sectionOf } from '#lib/wiki/sections.js';
	import { JOBS, areaLabel } from '#lib/wiki/types.js';
	import { hasAcademy } from '#lib/team.js';
	import DocRows from '#lib/components/library/DocRows.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const p = $derived(data.page);
	const look = $derived(sectionOf(p));
	const section = $derived(data.crumbs[0]?.title ?? areaLabel(p.area));
	// Job pills only when they add something the section does not already say.
	const jobs = $derived(JOBS.filter((j) => p.jobs.includes(j.id) && j.tone !== look.tone));
	const checklist = $derived(isJobSection(p.slug));
	const headings = $derived(contentsOf(data.doc.headings));

	let copied = $state(false);
	let helped = $state<'yes' | 'no' | null>(null);
	let more = $state<HTMLDetailsElement>();
	let timer: ReturnType<typeof setTimeout> | undefined;
	onDestroy(() => clearTimeout(timer));

	// A new guide: forget the copied state and the answer to "did this help?".
	$effect(() => {
		void p.id;
		copied = false;
		helped = null;
	});

	// The answer is counted (counts only, never who) so coordinators can see which guides to
	// improve on /admin/report. Counting must never get in the way of reading.
	function answer(a: 'yes' | 'no') {
		helped = a;
		try {
			void fetch('/wiki/helpful.json', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ page: p.id, answer: a }),
				keepalive: true
			}).catch(() => {});
		} catch {
			// offline or blocked: the answer still shows, it just is not counted
		}
	}

	async function copyLink() {
		try {
			await navigator.clipboard.writeText(location.href.split('#')[0]);
		} catch {
			/* no clipboard: the address bar has it */
		}
		copied = true;
		clearTimeout(timer);
		timer = setTimeout(() => (copied = false), 2200);
		if (more) more.open = false;
	}
	function print() {
		if (more) more.open = false;
		window.print();
	}
</script>

<svelte:head>
	<title>{p.title} · Guides · Crestview Media Team</title>
</svelte:head>

{#snippet helpBody()}
	{#if helped === null}
		<div class="help-acts">
			<Button variant="secondary" icon="check" onclick={() => answer('yes')}>Yes, it did</Button>
			<Button variant="secondary" onclick={() => answer('no')}>No, I'm still stuck</Button>
		</div>
	{:else if helped === 'yes'}
		<p class="help-p" role="status">Good. Thank you for checking.</p>
	{:else}
		<div class="stuck" role="status">
			<p class="help-p">
				{#if p.ask}Ask {p.ask}: they will know what to do.{:else}Ask a coordinator: they will know
					what to do.{/if}
				Meanwhile, try the fixes for what you can see or hear.
			</p>
			<div class="help-acts">
				<Button href="/wiki/troubleshooting" icon="wrench">Something is wrong</Button>
				<Button variant="secondary" icon="search" onclick={() => openSearch()}>
					Search the guides
				</Button>
				<Button variant="secondary" href="/team">See the team</Button>
			</div>
		</div>
	{/if}
	{#if p.ask && helped !== 'no'}
		<p class="who">Who to ask about this: <strong>{p.ask}</strong></p>
	{/if}
{/snippet}

<PageAside compact measure="50rem" label="About this guide">
	<header class="gh tone-{look.tone}">
		<div class="bar">
			<nav class="crumbs" aria-label="Where you are">
				<ol>
					{#if hasAcademy(data.myRoles)}
						<li><a href="/my/learn">Academy</a></li>
					{/if}
					<li><a href="/wiki">Guides</a></li>
					{#each data.crumbs as c (c.id)}
						<li><a href="/wiki/{c.slug}">{c.title}</a></li>
					{/each}
				</ol>
			</nav>

			<!-- With the aside beside the guide the same actions are there: no second copy here. -->
			<div class="tools pa-folded-only">
				<button type="button" class="tool wide-only" onclick={copyLink}>
					<Icon name={copied ? 'check' : 'link'} size={18} />{copied ? 'Link copied' : 'Copy link'}
				</button>
				<button type="button" class="tool wide-only" onclick={print}>
					<Icon name="print" size={18} />Print
				</button>
				{#if checklist}
					<a class="tool wide-only" href="/my/checklist">
						<Icon name="list" size={18} />My checklist
					</a>
				{/if}
				{#if data.canEdit}
					<a class="tool edit wide-only" href="/admin/wiki/{p.id}">
						<Icon name="edit" size={18} />Edit
					</a>
				{/if}
				<details class="more" bind:this={more}>
					<summary class="tool"><Icon name="menu" size={18} />More</summary>
					<div class="menu">
						<button type="button" class="mi" onclick={copyLink}>
							<Icon name={copied ? 'check' : 'link'} size={20} />{copied
								? 'Link copied'
								: 'Copy link'}
						</button>
						<button type="button" class="mi" onclick={print}>
							<Icon name="print" size={20} />Print
						</button>
						{#if checklist}
							<a class="mi" href="/my/checklist"><Icon name="list" size={20} />My checklist</a>
						{/if}
						{#if data.canEdit}
							<a class="mi" href="/admin/wiki/{p.id}">
								<Icon name="edit" size={20} />Edit this page
							</a>
						{/if}
					</div>
				</details>
			</div>
		</div>

		{#if data.archived}
			<p class="archived" role="note">
				<Icon name="info" size={22} />
				<span>
					<strong>This guide is archived.</strong> The team cannot see it. You can bring it back from
					the Guides page in the coordinator area.
				</span>
			</p>
		{/if}

		<div class="cover" aria-hidden="true"></div>
		<div class="ident"><SectionIcon {look} size="lg" /></div>
		<h1>{p.title}</h1>
		{#if p.summary}<p class="lede">{p.summary}</p>{/if}
		<p class="meta">
			{#if section}<span class="sec">{section}</span>{/if}
			{#each jobs as j (j.id)}<Badge tone={j.tone}>{j.label}</Badge>{/each}
			<span class="edited">{editedLine(p.updatedAt, p.updatedBy)}</span>
		</p>
	</header>

	<GuideBody doc={data.doc} pageKey={p.id} tickPrefix="cv-wiki-ticks" sizes={data.sizes} />

	<!-- Below the guide while the aside is folded; in the aside (same answer, same state) beside it. -->
	<section class="help pa-folded-only" aria-labelledby="help-h">
		<h2 id="help-h" class="help-h">Did this guide help?</h2>
		{@render helpBody()}
	</section>

	{#if data.sources.length}
		<section class="sources">
			<Card title="Source documents" pad="flush">
				<DocRows docs={data.sources} />
			</Card>
		</section>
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

	{#snippet aside()}
		<Card class="pa-beside-only" title="This guide" pad="md">
			<div class="pa-acts">
				<Button variant="secondary" full icon={copied ? 'check' : 'link'} onclick={copyLink}>
					{copied ? 'Link copied' : 'Copy link'}
				</Button>
				<Button variant="secondary" full icon="print" onclick={print}>Print</Button>
				{#if checklist}
					<Button variant="secondary" full icon="list" href="/my/checklist">My checklist</Button>
				{/if}
				{#if data.canEdit}
					<Button variant="secondary" full icon="edit" href="/admin/wiki/{p.id}">
						Edit this page
					</Button>
				{/if}
			</div>
		</Card>
		{#if worthContents(headings)}
			<div class="aside-toc">
				<Card title="On this page" pad="flush">
					<OnThisPage {headings} />
				</Card>
			</div>
		{/if}
		<Card class="pa-beside-only" title="Did this guide help?" pad="md">
			<div class="pa-acts">{@render helpBody()}</div>
		</Card>
	{/snippet}
</PageAside>

<style>
	.sources {
		margin-top: var(--s-6);
	}
	/* Section colours for the cover band; the icon tile has its own. */
	.gh {
		--tone: var(--sf2);
		container: guide / inline-size;
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.tone-sound {
		--tone: var(--soundbg);
	}
	.tone-pp {
		--tone: var(--ppbg);
	}
	.tone-stream {
		--tone: var(--streambg);
	}
	.tone-cam {
		--tone: var(--cambg);
	}
	.tone-warn {
		--tone: var(--warnbg);
	}
	.tone-info {
		--tone: var(--accbg);
	}
	.bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-width: 0;
	}
	.crumbs {
		min-width: 0;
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
		min-width: 0;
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
	.tools {
		flex-shrink: 0;
		display: flex;
		align-items: center;
		gap: 2px;
	}
	.tool {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: var(--tap);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-pill);
		background: transparent;
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: 600;
		text-decoration: none;
		white-space: nowrap;
		cursor: pointer;
		transition:
			background-color var(--dur-1) var(--press),
			color var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.tool:hover {
			background: var(--sf2);
			color: var(--acc);
		}
	}
	.tool.edit {
		color: var(--acc);
		box-shadow: inset 0 0 0 1px var(--ln2);
		margin-left: var(--s-1);
	}
	.tool:focus-visible,
	.mi:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	.wide-only {
		display: none;
	}
	.more {
		position: relative;
	}
	.more summary {
		list-style: none;
		box-shadow: inset 0 0 0 1px var(--ln2);
	}
	.more summary::-webkit-details-marker {
		display: none;
	}
	.menu {
		position: absolute;
		right: 0;
		top: calc(100% + var(--s-2));
		z-index: 30;
		min-width: 15rem;
		padding: var(--s-2);
		display: flex;
		flex-direction: column;
		border-radius: var(--r-md);
		background: var(--sf);
		box-shadow: var(--e-3);
	}
	.mi {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--btn-h);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-weight: 600;
		text-align: left;
		text-decoration: none;
		cursor: pointer;
	}
	.mi:hover {
		background: var(--sf2);
	}
	/* The tools fit beside the breadcrumb only when the column is wide enough. */
	@container guide (min-width: 46rem) {
		.wide-only {
			display: inline-flex;
		}
		.more {
			display: none;
		}
	}
	.archived {
		display: flex;
		gap: var(--s-3);
		align-items: flex-start;
		margin: var(--s-3) 0 0;
		padding: var(--s-4) var(--s-5);
		border-radius: var(--r-md);
		background: var(--warnbg);
		box-shadow: inset 4px 0 0 var(--warn);
		color: var(--ink);
	}
	/* Notion's cover and page icon, drawn from the section's tint: no pictures, no emoji. */
	.cover {
		height: 56px;
		margin-top: var(--s-2);
		border-radius: var(--r-md);
		background:
			linear-gradient(90deg, var(--tone), color-mix(in srgb, var(--tone) 35%, transparent)),
			var(--bg);
		box-shadow: inset 0 0 0 1px var(--ln);
	}
	.ident {
		display: flex;
		margin: -32px 0 var(--s-3) var(--s-4);
	}
	h1 {
		margin: 0;
		font-weight: 700;
		font-size: var(--t-2xl);
		line-height: 1.15;
		letter-spacing: -0.01em;
		color: var(--ink);
		overflow-wrap: anywhere;
	}
	.lede {
		margin: var(--s-3) 0 0;
		font-size: var(--t-md);
		line-height: 1.45;
		color: var(--ink2);
		max-width: 62ch;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		margin: var(--s-3) 0 0;
		padding-bottom: var(--s-5);
		border-bottom: 1px solid var(--ln);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.sec {
		font-weight: 700;
		color: var(--ink);
	}
	@media (min-width: 1024px) {
		.cover {
			height: 72px;
		}
		.ident {
			margin-top: -36px;
		}
	}

	.help {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		padding: var(--s-6) 0 0;
		border-top: 1px solid var(--ln);
	}
	.help-h {
		margin: 0;
		font-size: var(--t-md);
		font-weight: 700;
	}
	.help-acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
	.help-p {
		margin: 0;
		color: var(--ink);
		max-width: 62ch;
	}
	.stuck {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		padding: var(--s-5);
		border-radius: var(--r-md);
		background: var(--skybg);
	}
	.who {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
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
	@media (prefers-reduced-motion: reduce) {
		.tool {
			transition: none;
		}
	}

	@media print {
		.bar,
		.cover,
		.ident,
		.help,
		.pn,
		.kids {
			display: none;
		}
	}
</style>
