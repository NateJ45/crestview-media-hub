<script lang="ts">
	// One guide (2026-11-22 polish; phone first since wave 2.8): the answer on the first screen.
	// Under 1280px the layout's guide bar carries back, progress, Contents and Search, so here
	// it is title, summary, body. The back link row with its tools shows from 1280px, the
	// section's cover band and the edited line in the header from 1024px. The end of a guide, in
	// order: "Did this guide help?", "Suggest a fix", the edited line (phones), source
	// documents, the guides under it, previous and next, then "Back to search".
	import GuideCover from '#lib/components/wiki/GuideCover.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import BackLink from '#lib/components/ui/BackLink.svelte';
	import GuideBody from '#lib/editor/BlockBody.svelte';
	import {
		backToSearch,
		openSearch,
		searchState
	} from '#lib/components/wiki/search-state.svelte.js';
	import { wikiUi } from '#lib/components/wiki/wiki-ui.svelte.js';
	import SuggestFix from '#lib/components/feedback/SuggestFix.svelte';
	import OnThisPage from '#lib/components/wiki/OnThisPage.svelte';
	import ReadingTrack from '#lib/components/wiki/ReadingTrack.svelte';
	import { Badge, Button, Card, ListRow, PageAside, Sheet } from '#lib/components/ui/index.js';
	import { CHECKING_CHIP, trainerById } from '#lib/trainers.js';
	import { contentsOf, worthContents } from '#lib/page-aside.js';
	import { editedLine } from '#lib/wiki/reader.js';
	import { isJobSection, sectionOf } from '#lib/wiki/sections.js';
	import { JOBS, areaLabel } from '#lib/wiki/types.js';
	import SourceDocs from '#lib/components/library/SourceDocs.svelte';
	import SharePanel from '#lib/components/SharePanel.svelte';
	import { tick, type Component, type ComponentProps } from 'svelte';
	import { goto, invalidate } from '$app/navigation';
	import { page as route } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import { assignHref } from '#lib/learning-assign.js';
	import { toast } from '#lib/toast.svelte.js';
	import { keepPlace, placeIn, type Place } from '#lib/wiki/place.js';
	import { openWords, type OpenWords } from '#lib/wiki/words.js';
	// The type only: the editor itself comes in when someone presses Edit.
	import type GuideWords from '#lib/components/wiki/GuideWords.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const p = $derived(data.page);
	const look = $derived(sectionOf(p));
	// The one way back (M20): the nearest parent guide, else Guides. Never a slash trail.
	const up = $derived.by(() => {
		const c = data.crumbs.at(-1);
		return c ? { href: `/wiki/${c.slug}`, label: c.title } : { href: '/wiki', label: 'Guides' };
	});
	const section = $derived(data.crumbs[0]?.title ?? areaLabel(p.area));
	// Job pills only when they add something the section does not already say.
	const jobs = $derived(JOBS.filter((j) => p.jobs.includes(j.id) && j.tone !== look.tone));
	const checklist = $derived(isJobSection(p.slug));
	const headings = $derived(contentsOf(data.doc.headings));
	const trainer = $derived(data.trainer ? trainerById(data.trainer) : null);
	// "Assign" opens Assigned learning on this guide (learning.assign; DESIGN.md "Assigned
	// learning"). A course lesson is given through its course, so it has none.
	const assign = $derived(
		can(route.data.myRoles, 'learning.assign') && p.area !== 'course'
			? assignHref('guide', p.slug)
			: null
	);

	let helped = $state<'yes' | 'no' | null>(null);
	const doing = $derived(`Reading the guide "${p.title}"`);

	// A new guide: close the share sheet and forget the answer to "did this help?". By its id, so
	// reading the same guide again (after a publish) is not a new one.
	const pageId = $derived(p.id);
	$effect(() => {
		void pageId;
		wikiUi.shareOpen = false;
		helped = null;
		words = null;
	});

	// "Edit" turns the words into the writing area where they stand (wiki/GuideWords, DESIGN.md
	// "Edit on the guide"). The link still goes to the full editor: with no script, in a new tab,
	// and for a guide whose changes are not published yet.
	const fullEditor = $derived(`/admin/wiki/${p.id}?from=guide`);
	let words = $state.raw<OpenWords | null>(null);
	let Editor = $state.raw<Component<ComponentProps<typeof GuideWords>> | null>(null);
	let opening = $state(false);
	let bodyEl = $state<HTMLElement>();
	let place: Place | null = null;

	/** A plain press edits here; with a modifier key the link opens the full editor as links do. */
	function editHere(e: MouseEvent) {
		if (e.ctrlKey || e.metaKey || e.shiftKey || e.button > 0) return;
		e.preventDefault();
		void edit();
	}
	// The phone's Contents sheet has the same Edit (wiki/GuideBar).
	$effect(() => {
		if (!wikiUi.editAsked) return;
		wikiUi.editAsked = false;
		void edit();
	});
	async function edit() {
		if (opening || words) return;
		opening = true;
		const id = p.id;
		try {
			const [got, mod] = await Promise.all([
				openWords(id),
				import('#lib/components/wiki/GuideWords.svelte')
			]);
			if (id !== p.id) return;
			if (got.ok) {
				place = placeIn(bodyEl);
				Editor = mod.default;
				words = got.words;
			} else if (got.full) await goto(fullEditor);
			else toast.show({ message: got.message, tone: 'error' });
		} catch {
			// The editor itself did not load: the full one is a page of its own.
			await goto(fullEditor);
		} finally {
			opening = false;
		}
	}
	async function doneEditing(published: boolean) {
		if (published) await invalidate('guide:words');
		if (!words) return;
		const back = placeIn(editorEl);
		words = null;
		await tick();
		keepPlace(() => bodyEl, back);
		[...document.querySelectorAll<HTMLElement>('[data-edit] a')]
			.find((a) => a.offsetParent)
			?.focus({ preventScroll: true });
	}
	let editorEl = $state<HTMLElement>();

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

	/** Copy link and the QR code, in a sheet (the aside holds the same panel when it is beside the guide). */
	function share() {
		wikiUi.shareOpen = true;
	}
	function print() {
		window.print();
	}
</script>

<svelte:head>
	<title>{p.title} · Guides · Crestview Media &amp; Worship</title>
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
				{#if p.ask}Ask {p.ask}: they will know what to do.{:else}Ask a leader: they will know what
					to do.{/if}
				Meanwhile, try the fixes for what you can see or hear.
			</p>
			<div class="help-acts">
				<Button href="/wiki/troubleshooting" icon="wrench">Something is wrong</Button>
				<Button variant="secondary" icon="search" onclick={() => openSearch()}>
					Search the guides
				</Button>
				<Button variant="secondary" href="/team">See the team</Button>
			</div>
			<SuggestFix label="Tell us what was missing" kind="confusing" {doing} />
		</div>
	{/if}
	{#if p.ask && helped !== 'no'}
		<p class="who">Who to ask about this: <strong>{p.ask}</strong></p>
	{/if}
{/snippet}

<Sheet bind:open={wikiUi.shareOpen} title="Share this guide">
	<SharePanel url="{route.url.origin}/wiki/{p.slug}" name={p.title} />
</Sheet>

<PageAside compact measure="44rem" label="About this guide">
	<header class="gh">
		<div class="bar">
			<BackLink href={up.href} label={up.label} />

			<!-- With the aside beside the guide the same actions are there: no second copy here. -->
			<div class="tools pa-folded-only">
				<button type="button" class="tool" onclick={share}>
					<Icon name="link" size={18} />Share
				</button>
				<button type="button" class="tool" onclick={print}>
					<Icon name="print" size={18} />Print
				</button>
				{#if checklist}
					<a class="tool" href="/my/checklist">
						<Icon name="list" size={18} />My checklist
					</a>
				{/if}
				{#if assign}
					<a class="tool" href={assign}><Icon name="route" size={18} />Assign</a>
				{/if}
			</div>
		</div>

		{#if data.archived}
			<p class="archived" role="note">
				<Icon name="info" size={22} />
				<span>
					<strong>This guide is archived.</strong> The team cannot see it. You can bring it back from
					the Guides page in the leaders area.
				</span>
			</p>
		{/if}

		{#if !words}
			<GuideCover
				{look}
				{section}
				href={data.crumbs[0] ? `/wiki/${data.crumbs[0].slug}` : '/wiki'}
			/>
			<h1>{p.title}</h1>
			{#if p.summary}<p class="lede">{p.summary}</p>{/if}
			<div class="under" class:bare={!jobs.length && !data.canEdit}>
				<p class="meta" class:bare={!jobs.length}>
					{#each jobs as j (j.id)}<Badge tone={j.tone}>{j.label}</Badge>{/each}
					<span class="edited">
						<Icon name="clock" size={16} />{data.minutes} min read · {editedLine(
							p.updatedAt,
							p.updatedBy
						)}
					</span>
				</p>
				{#if data.canEdit}
					<!-- By the title while the aside is folded; first in the aside, which stays in view,
					     when it is beside the guide. -->
					<span class="pa-folded-only" data-edit>
						<a class="tool edit" href={fullEditor} aria-busy={opening} onclick={editHere}>
							<Icon name="edit" size={18} />{opening ? 'Opening' : 'Edit this guide'}
						</a>
					</span>
				{/if}
			</div>
		{/if}
	</header>

	{#if words && Editor}
		<div bind:this={editorEl}>
			{#key words}
				<Editor id={p.id} {words} {place} ondone={doneEditing} />
			{/key}
		</div>
	{:else}
		<div class="words" bind:this={bodyEl}>
			{#if data.track}
				<ReadingTrack
					page={p.id}
					reading={data.reading}
					placement="bar"
					onread={(r) => (wikiUi.read = r)}
				>
					<GuideBody doc={data.doc} pageKey={p.id} tickPrefix="cv-wiki-ticks" sizes={data.sizes} />
				</ReadingTrack>
			{:else}
				<GuideBody doc={data.doc} pageKey={p.id} tickPrefix="cv-wiki-ticks" sizes={data.sizes} />
			{/if}
		</div>

		<!-- Below the guide while the aside is folded; in the aside (same answer, same state) beside it.
	     One calm panel (2026-12-05): the question and its two answers on one line, then who to ask,
	     a fix to suggest and the way back to the search, as quiet links. -->
		<section class="help pa-folded-only" aria-labelledby="help-h">
			<div class="help-top">
				<h2 id="help-h" class="help-h">Did this guide help?</h2>
				{#if helped === null}
					<div class="help-acts">
						<Button variant="secondary" size="sm" icon="thumbs-up" onclick={() => answer('yes')}>
							Yes
						</Button>
						<Button variant="secondary" size="sm" icon="thumbs-down" onclick={() => answer('no')}>
							No, I'm stuck
						</Button>
					</div>
				{/if}
			</div>
			{#if helped !== null}{@render helpBody()}{/if}
			<div class="help-foot">
				{#if p.ask && helped === null}<span>Who to ask: <strong>{p.ask}</strong></span>{/if}
				<SuggestFix kind="confusing" {doing} />
				{#if searchState.lastQuery}
					<Button variant="quiet" size="sm" icon="search" onclick={() => backToSearch()}>
						Back to search
					</Button>
				{/if}
			</div>
		</section>
		<p class="edited-end">{data.minutes} min read. {editedLine(p.updatedAt, p.updatedBy)}</p>

		<SourceDocs docs={data.sources} />

		{#if data.children.length}
			<section class="kids" aria-labelledby="kids-h">
				<h2 id="kids-h" class="h2">In this section</h2>
				<div class="kid-rows">
					<Card pad="flush" label="In this section">
						<ul class="ui-list">
							{#each data.children as c (c.id)}
								<ListRow
									title={c.title}
									meta={c.summary || undefined}
									metaLines={2}
									href="/wiki/{c.slug}"
								/>
							{/each}
						</ul>
					</Card>
				</div>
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
	{/if}

	{#snippet aside()}
		{#if words}
			<Card class="pa-beside-only" title="Editing" pad="md">
				<p class="help-p">
					Change any words, then Publish. The team keeps the old version until you do. Who it is
					for, symptoms and history are in the full editor.
				</p>
				<div class="pa-acts">
					<Button variant="quiet" icon="edit" href={fullEditor}>Open the full editor</Button>
				</div>
			</Card>
		{:else}
			<!-- With no trainer link the card holds only the beside-only tools, so it folds away with them. -->
			<Card class={trainer ? '' : 'pa-beside-only'} title="This guide" pad="md">
				<!-- Print, share, checklist and edit are in the header tools while folded; the trainer link stays. -->
				<div class="pa-beside-only">
					<div class="pa-acts">
						{#if data.canEdit}
							<span data-edit>
								<Button variant="secondary" full icon="edit" href={fullEditor} onclick={editHere}>
									{opening ? 'Opening' : 'Edit this guide'}
								</Button>
							</span>
						{/if}
						<Button variant="secondary" full icon="print" onclick={print}>Print</Button>
						<Button variant="secondary" full icon="link" onclick={share}>Share</Button>
						{#if checklist}
							<Button variant="secondary" full icon="list" href="/my/checklist">
								My checklist
							</Button>
						{/if}
						{#if assign}
							<Button variant="secondary" full icon="route" href={assign}>Assign</Button>
						{/if}
						{#if searchState.lastQuery}
							<Button variant="secondary" full icon="search" onclick={() => backToSearch()}>
								Back to search
							</Button>
						{/if}
						<SuggestFix kind="confusing" {doing} />
					</div>
				</div>
				{#if trainer}
					<div class="pa-acts trainer">
						<Button variant="secondary" full iconEnd="arrow-right" href={trainer.href}>
							{trainer.aside}
						</Button>
						{#if !route.data.settings.checked[trainer.id]}
							<span class="chk"><Badge tone="info">{CHECKING_CHIP}</Badge></span>
						{/if}
					</div>
				{/if}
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
		{/if}
	{/snippet}
</PageAside>

<style>
	.gh {
		container: guide / inline-size;
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	/* The back link row and its tools: from 1280px, where the guide bar (the layout's) has
	   gone. Under that the bar has the way back and the Contents sheet has the tools. */
	.bar {
		display: none;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0 var(--s-3);
		min-width: 0;
	}
	@media (min-width: 1280px) {
		.bar {
			display: flex;
		}
	}
	.tools {
		flex-shrink: 0;
		display: flex;
		align-items: center;
		gap: var(--s-h);
	}
	.tool {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		min-height: var(--tap);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-pill);
		background: transparent;
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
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
		box-shadow: var(--ring-firm);
		margin-left: var(--s-1);
	}
	/* Under the title: what it is for and when it was edited, and a leader's Edit at the far end
	   (on its own on a phone, where the edited line waits at the end of the guide). */
	.under {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-1) var(--s-3);
		margin: var(--s-3) 0 0;
		padding-bottom: var(--s-3);
	}
	.under.bare {
		display: none;
	}
	.under .tool.edit {
		margin-left: 0;
		background: var(--sf);
	}
	.tool:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	.archived {
		display: flex;
		gap: var(--s-3);
		align-items: flex-start;
		margin: var(--s-3) 0 0;
		padding: var(--s-4) var(--s-5);
		border-radius: var(--r-sm);
		background: var(--warnbg);
		box-shadow: inset 4px 0 0 var(--warn);
		color: var(--ink);
	}
	.chk {
		display: flex;
	}
	.trainer {
		margin-top: var(--s-3);
	}
	.trainer:first-child {
		margin-top: 0;
	}
	h1 {
		margin: 0;
		font-weight: var(--w-bold);
		font-size: var(--t-2xl);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-head);
		color: var(--ink);
		overflow-wrap: anywhere;
	}
	.lede {
		margin: var(--s-3) 0 0;
		font-size: var(--t-md);
		line-height: var(--lh-body);
		color: var(--ink2);
		max-width: 62ch;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	/* Phones: title, summary, body, with nothing between. Job badges only when there are any;
	   the edited line waits at the end of the guide. */
	.meta.bare,
	.meta .edited {
		display: none;
	}
	.edited-end {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	@media (min-width: 1024px) {
		.under,
		.under.bare {
			display: flex;
			padding-bottom: var(--s-4);
			border-bottom: 1px solid var(--ln);
		}
		.meta,
		.meta.bare {
			display: flex;
		}
		.meta .edited {
			display: inline-flex;
			align-items: center;
			gap: var(--s-1h);
		}
		.edited-end {
			display: none;
		}
	}
	.kid-rows {
		display: block;
	}
	@media (min-width: 640px) {
		.kid-rows {
			display: none;
		}
	}

	.help {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		padding: var(--s-4) var(--s-5);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--ring);
	}
	.help-top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-4);
	}
	.help-h {
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
	}
	.help-foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 var(--s-4);
		padding-top: var(--s-2);
		border-top: 1px solid var(--ln);
		font-size: var(--t-sm);
		color: var(--ink2);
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
		border-radius: var(--r-sm);
		background: var(--skybg);
	}
	.who {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}

	.h2 {
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
		margin: 0 0 var(--s-3);
	}
	.grid {
		display: none;
	}
	@media (min-width: 640px) {
		.grid {
			display: grid;
		}
	}
	.grid {
		list-style: none;
		margin: 0;
		padding: 0;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
		gap: var(--s-4);
	}
	.k-title {
		font-weight: var(--w-bold);
		font-size: var(--t-md);
		line-height: var(--lh-snug);
		color: var(--ink);
	}
	.k-sum {
		color: var(--ink2);
		line-height: var(--lh-body);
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
		font-weight: var(--w-bold);
		color: var(--acc);
	}
	.pn-dir.end,
	.pn-title.end {
		justify-content: flex-end;
		text-align: right;
	}
	.pn-title {
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-snug);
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
		.help,
		.edited-end,
		.pn,
		.kids {
			display: none;
		}
	}
</style>
