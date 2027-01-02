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
	import { guideTeam } from '#lib/feedback.js';
	import { inWorshipArea } from '#lib/worship-access.js';
	import { onMount } from 'svelte';
	import OnThisPage from '#lib/components/wiki/OnThisPage.svelte';
	import ReadingTrack from '#lib/components/wiki/ReadingTrack.svelte';
	import EditArea from '#lib/components/wiki/EditArea.svelte';
	import EditingCard from '#lib/components/wiki/EditingCard.svelte';
	import EditLink from '#lib/components/wiki/EditLink.svelte';
	import GuideDone from '#lib/components/wiki/GuideDone.svelte';
	import GuideFacts from '#lib/components/wiki/GuideFacts.svelte';
	import { Button, Card, ListRow, PageAside, Sheet, Sketch } from '#lib/components/ui/index.js';
	import { JOB_SKETCH } from '#lib/sketches.js';
	import { jobName } from '#lib/catalog.js';
	import { quickSave } from '#lib/forms/quick-save.js';
	import { toast } from '#lib/toast.svelte.js';
	import { CHECKING_CHIP, trainerById } from '#lib/trainers.js';
	import { contentsOf, worthContents } from '#lib/page-aside.js';
	import { editedLine } from '#lib/wiki/reader.js';
	import { isJobSection, sectionOf } from '#lib/wiki/sections.js';
	import { JOBS, areaLabel } from '#lib/wiki/types.js';
	import SourceDocs from '#lib/components/library/SourceDocs.svelte';
	import SharePanel from '#lib/components/SharePanel.svelte';
	import { afterNavigate } from '$app/navigation';
	import { page as route } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import { assignHref } from '#lib/learning-assign.js';
	import { EditHere } from '#lib/wiki/edit-here.svelte.js';
	// The type only: the editor itself comes in when someone presses Edit.
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const p = $derived(data.page);
	const look = $derived(sectionOf(p));
	// The step of their own learning path this guide is (`guideStep`): always for a path they are on,
	// and for a job they are only looking at when they came here from its path.
	let cameFrom = $state(false);
	afterNavigate(({ from, type }) => {
		// Reading the same guide again (after a tick or a publish) is not a new arrival.
		if (type !== 'goto' || from?.url.pathname !== route.url.pathname)
			cameFrom = from?.url.pathname === '/my/learn/paths';
	});
	const step = $derived(data.step && (data.step.mine || cameFrom) ? data.step : null);
	// The one way back (M20): the path they came from, the nearest parent guide, else Guides.
	const up = $derived.by(() => {
		if (step && cameFrom)
			return { href: `/my/learn/paths?job=${step.job}`, label: `${jobName(step.job)} path` };
		const c = data.crumbs.at(-1);
		return c ? { href: `/wiki/${c.slug}`, label: c.title } : { href: '/wiki', label: 'Guides' };
	});
	const section = $derived(data.crumbs[0]?.title ?? areaLabel(p.area));
	// Job pills only when they add something the section does not already say.
	const jobs = $derived(JOBS.filter((j) => p.jobs.includes(j.id) && j.tone !== look.tone));
	const checklist = $derived(isJobSection(p.slug));
	const headings = $derived(contentsOf(data.doc.headings));
	// A guide about a job opens with the job's own drawing beside its title.
	const art = $derived(JOB_SKETCH[look.tone as keyof typeof JOB_SKETCH]);
	const trainer = $derived(data.trainer ? trainerById(data.trainer) : null);
	// "Assign" opens Assigned learning on this guide (learning.assign; DESIGN.md "Assigned
	// learning"). A course lesson is given through its course, so it has none.
	const assign = $derived(
		can(route.data.myRoles, 'learning.assign') && p.area !== 'course'
			? assignHref('guide', p.slug)
			: null
	);

	// "Mark as read" (wiki/GuideDone): kept as read, and the path step it was opened from ticked.
	let track = $state<ReturnType<typeof ReadingTrack>>();
	let marking = $state(false);
	async function markRead() {
		if (marking) return;
		marking = true;
		const kept = await track?.markRead();
		const s = step;
		if (s && !s.done) {
			const fields = { job: s.job, step: s.id };
			await quickSave({
				action: '/my/learn/paths?/tick',
				fields: { ...fields, done: '1' },
				said: `Done: ${s.title}.`,
				undo: { ...fields, done: '0' }
			});
		} else if (kept === false)
			toast.show({ message: 'That did not save. Please try again.', tone: 'error' });
		marking = false;
	}

	let helped = $state<'yes' | 'no' | null>(null);

	// A new guide: close the share sheet and forget the answer to "did this help?". By its id, so
	// reading the same guide again (after a publish) is not a new one.
	const pageId = $derived(p.id);
	$effect(() => {
		void pageId;
		wikiUi.shareOpen = false;
		helped = null;
		edit.close();
	});

	// "Edit" turns the words into the writing area where they stand (wiki/edit-here.svelte.ts,
	// DESIGN.md "Edit on the guide").
	const edit = new EditHere(() => ({
		id: p.id,
		what: 'guide',
		full: `/admin/wiki/${p.id}?from=guide`
	}));
	onMount(() => void edit.arrive(data.canEdit));
	// The phone's Contents sheet has the same Edit (wiki/GuideBar).
	$effect(() => {
		if (!wikiUi.editAsked) return;
		wikiUi.editAsked = false;
		void edit.start();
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

{#snippet yesNo()}
	<div class="help-acts">
		<Button variant="secondary" size="sm" icon="thumbs-up" onclick={() => answer('yes')}>
			Yes
		</Button>
		<Button variant="secondary" size="sm" icon="thumbs-down" onclick={() => answer('no')}>
			No, I'm stuck
		</Button>
	</div>
{/snippet}

{#snippet doneHere(lead: boolean)}
	<GuideDone
		read={!!wikiUi.read?.done}
		{step}
		next={data.next}
		{lead}
		busy={marking}
		onread={markRead}
	/>
{/snippet}

{#snippet helpBody()}
	{#if helped === null}
		{@render yesNo()}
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
			{@render putRight('Tell us what was missing')}
		</div>
	{/if}
	{#if p.ask && helped !== 'no'}
		<p class="who">Who to ask about this: <strong>{p.ask}</strong></p>
	{/if}
{/snippet}

<!-- Somebody who may edit is offered the words themselves; a reader says what is wrong, and to whom. -->
{#snippet putRight(label: string)}
	{#if data.canEdit}
		<Button variant="quiet" size="sm" icon="edit" onclick={() => void edit.start()}>
			Put it right here
		</Button>
	{:else}
		<SuggestFix
			{label}
			doing={`Reading the guide "${p.title}"`}
			about={`the guide "${p.title}"`}
			team={guideTeam(p.jobs, p.area)}
			what={inWorshipArea(p.area) ? 'worshipGuide' : 'guide'}
		/>
	{/if}
{/snippet}

<Sheet bind:open={wikiUi.shareOpen} title="Share this guide">
	<SharePanel url="{route.url.origin}/wiki/{p.slug}" name={p.title} />
</Sheet>

<PageAside compact pair measure="44rem" label="About this guide">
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

		{#if !edit.words}
			<div class="top">
				<div class="top-w">
					<GuideCover
						{look}
						{section}
						href={data.crumbs[0] ? `/wiki/${data.crumbs[0].slug}` : '/wiki'}
					/>
					<h1>{p.title}</h1>
					{#if p.summary}<p class="lede">{p.summary}</p>{/if}
				</div>
				{#if art}<div class="art"><Sketch name={art} size={112} now /></div>{/if}
			</div>
			{#snippet editByTitle()}
				<!-- By the title while the aside is folded; first in the aside, which stays in view, when
				     it is beside the guide. -->
				<span class="pa-folded-only"><EditLink {edit} /></span>
			{/snippet}
			<GuideFacts
				{jobs}
				edited="{data.minutes} min read · {editedLine(p.updatedAt, p.updatedBy)}"
				action={data.canEdit ? editByTitle : undefined}
			/>
		{/if}
	</header>

	<EditArea {edit}>
		<div class="words" bind:this={edit.body}>
			{#if data.track}
				<ReadingTrack
					bind:this={track}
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

		{#if step}
			<div class="step pa-folded-only">{@render doneHere(true)}</div>
		{/if}

		<!-- Below the guide while the aside is folded; in the aside (same answer, same state) beside it.
	     One calm panel (2026-12-05): the question and its two answers on one line, then who to ask,
	     a fix to suggest and the way back to the search, as quiet links. -->
		<section class="help pa-folded-only" aria-labelledby="help-h">
			<div class="help-top">
				<h2 id="help-h" class="help-h">Did this guide help?</h2>
				{#if helped === null}{@render yesNo()}{/if}
			</div>
			{#if helped !== null}{@render helpBody()}{/if}
			<div class="help-foot">
				{#if p.ask && helped === null}<span>Who to ask: <strong>{p.ask}</strong></span>{/if}
				{@render putRight('Suggest a fix')}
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
	</EditArea>

	{#snippet aside()}
		{#if edit.words}
			<EditingCard {edit}>Who it is for, symptoms and history are in the full editor.</EditingCard>
		{:else}
			<!-- With no trainer link the card holds only the beside-only tools, so it folds away with them. -->
			<Card class={trainer ? '' : 'pa-beside-only'} title="This guide" pad="md">
				<!-- Print, share, checklist and edit are in the header tools while folded; the trainer link stays. -->
				<div class="pa-beside-only">
					<!-- One button leads: the words for somebody who may change them, "Mark as read" for
					     everybody else. The rest is one quiet list. -->
					<div class="pa-acts">
						{#if data.canEdit}<EditLink {edit} full lead />{/if}
						{#if data.track && (!data.canEdit || step)}
							{@render doneHere(!data.canEdit)}
						{/if}
					</div>
					<div class="more">
						{#if assign}<Button variant="quiet" icon="route" href={assign}>Assign</Button>{/if}
						<Button variant="quiet" icon="link" onclick={share}>Share</Button>
						<Button variant="quiet" icon="print" onclick={print}>Print</Button>
						{#if checklist}
							<Button variant="quiet" icon="list" href="/my/checklist">My checklist</Button>
						{/if}
						{#if searchState.lastQuery}
							<Button variant="quiet" icon="search" onclick={() => backToSearch()}>
								Back to search
							</Button>
						{/if}
						{#if !data.canEdit}{@render putRight('Suggest a fix')}{/if}
					</div>
				</div>
				{#if trainer}
					<div class="pa-acts trainer">
						<Button variant="secondary" full iconEnd="arrow-right" href={trainer.href}>
							{trainer.aside}
						</Button>
						{#if !route.data.settings.checked[trainer.id]}
							<span class="chk">{CHECKING_CHIP}</span>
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
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	/* The title and the job's drawing beside it, where there is room for both. */
	.top {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-items: center;
		gap: var(--s-6);
		min-width: 0;
	}
	.top-w {
		min-width: 0;
	}
	.art {
		display: none;
	}
	@container guide (min-width: 36rem) {
		.top:has(.art) {
			grid-template-columns: minmax(0, 1fr) auto;
		}
		.art {
			display: block;
		}
	}
	/* Finishing the step it was opened from, under the words on a phone. */
	.step {
		padding: var(--s-4);
		border-radius: var(--r-lg);
		background: var(--skybg);
	}
	/* Everything else you can do with a guide: one quiet list under the button that leads. */
	.more {
		display: grid;
		margin-top: var(--s-3);
		padding-top: var(--s-2);
		border-top: 1px solid var(--ln);
	}
	.more > :global(*) {
		justify-content: flex-start;
		min-height: var(--tap);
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
	/* Phones: when it was edited waits at the end of the guide (wiki/GuideFacts). */
	.edited-end {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	@media (min-width: 1024px) {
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
