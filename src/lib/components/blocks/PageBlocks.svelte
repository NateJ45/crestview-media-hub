<script lang="ts">
	// Draws a public page from its blocks, in order, skipping hidden ones. The heroes, the
	// strip of moments and the join band sit outside the page frame; everything else goes in `.page-wrap` (the hub preview, voices and closing band draw their own full-width band from a pseudo-element, so they need no bleed here), and a run of blocks with a `span` shares one `.dash` grid (the home dashboard).
	import { page } from '$app/state';
	import { benchPhotoRefs } from '#lib/blocks/bench.js';
	import { figureRows } from '#lib/blocks/figures.js';
	import { faqLines } from '#lib/blocks/faq-line.js';
	import { fillPageTokens } from '#lib/blocks/tokens.js';
	import {
		coordinatorList,
		coordinators as fallbackNames,
		creativeLeads,
		worshipLeads
	} from '#lib/content/involved.js';

	import type { Block, LiveData } from '#lib/blocks/types.js';
	import { scrollReveal } from '#lib/components/public/scroll-reveal.js';
	import BenchBlock from './BenchBlock.svelte';
	import FiguresBlock from './FiguresBlock.svelte';
	import CtaBlock from './CtaBlock.svelte';
	import ControlRoomBlock from './ControlRoomBlock.svelte';
	import FirstSundayBlock from './FirstSundayBlock.svelte';
	import FilmStripBlock from './FilmStripBlock.svelte';
	import JobPairBlock from './JobPairBlock.svelte';
	import LineupsBlock from './LineupsBlock.svelte';
	import RunningOrderBlock from './RunningOrderBlock.svelte';
	import PortfolioBlock from './PortfolioBlock.svelte';
	import LiveStageBlock from './LiveStageBlock.svelte';
	import SermonsBlock from './SermonsBlock.svelte';
	import TeamsBlock from './TeamsBlock.svelte';
	import PerksBlock from './PerksBlock.svelte';
	import ShadowSundaysBlock from './ShadowSundaysBlock.svelte';
	import DeskTourBlock from './DeskTourBlock.svelte';
	import GalleryBlock from './GalleryBlock.svelte';
	import GuidesBlock from './GuidesBlock.svelte';
	import HeroBlock from './HeroBlock.svelte';
	import HubPreviewBlock from './HubPreviewBlock.svelte';
	import ManifestoBlock from './ManifestoBlock.svelte';
	import MomentsBlock from './MomentsBlock.svelte';
	import JobCardsBlock from './JobCardsBlock.svelte';
	import NewsBlock from './NewsBlock.svelte';
	import OpenRolesBlock from './OpenRolesBlock.svelte';
	import PhotoBlock from './PhotoBlock.svelte';
	import QuoteBlock from './QuoteBlock.svelte';
	import SignInBlock from './SignInBlock.svelte';
	import StatementBlock from './StatementBlock.svelte';
	import StepsBlock from './StepsBlock.svelte';
	import StepsFaq from './parts/StepsFaq.svelte';
	import TextBlock from './TextBlock.svelte';
	import ThisSundayBlock from './ThisSundayBlock.svelte';
	import TryFormBlock from './TryFormBlock.svelte';
	import VerseBlock from './VerseBlock.svelte';
	import VideoBlock from './VideoBlock.svelte';
	import VoicesBlock from './VoicesBlock.svelte';

	let { blocks: authored, live = {} }: { blocks: Block[]; live?: LiveData } = $props();
	// {coordinators} fills from Setup C10 and {creativeLeads} from Hub settings (root layout
	// data), so copy never freezes the names.
	const blocks = $derived(
		fillPageTokens(authored, {
			coordinators: coordinatorList(page.data.coordinators ?? fallbackNames),
			creativeLeads: coordinatorList(page.data.settings?.creativeLeads ?? creativeLeads),
			worshipLeads: coordinatorList(page.data.settings?.worshipLeads ?? worshipLeads)
		})
	);

	const stageHasRecent = $derived(blocks.some((b) => b.type === 'liveStage' && !b.hidden));

	type Run = { kind: 'one'; block: Block } | { kind: 'dash'; blocks: Block[] };
	type Segment = { kind: 'bleed'; block: Block } | { kind: 'wrap'; runs: Run[]; flush?: boolean };

	// The hero, in every style, and the join band run edge to edge, outside the page frame.
	const bleeds = (b: Block) =>
		b.type === 'hero' ||
		b.type === 'cta' ||
		b.type === 'moments' ||
		b.type === 'manifesto' ||
		(b.type === 'tryForm' && b.variant === 'closing');
	const spans = (b: Block) => 'span' in b && !!b.span;
	// Sections that draw their own band and space (the dark staged statement, the jobs story, the
	// hub preview, the voices band): a frame holding one adds no padding or gap of its own, so no light strip shows
	// above, below or between them and the spacing is never doubled.
	const selfSpaced = (b: Block) =>
		(b.type === 'statement' && !!b.photos?.length) ||
		(b.type === 'jobCards' && (b.variant === 'story' || b.variant === 'carousel')) ||
		b.type === 'hubPreview' ||
		b.type === 'controlRoom' ||
		b.type === 'portfolio' ||
		b.type === 'filmStrip' ||
		b.type === 'jobPair' ||
		b.type === 'lineups' ||
		b.type === 'runningOrder' ||
		b.type === 'teams' ||
		b.type === 'figures' ||
		b.type === 'voices' ||
		(b.type === 'steps' && b.variant === 'stack');

	// A roles line right after the questions is drawn under their heading (round 2), not alone.
	const faqLine = $derived(faqLines(blocks));
	const benchPhotos = $derived(benchPhotoRefs(blocks));
	const handedOver = $derived(new Set([...faqLine.values()].map((b) => b.id)));

	// A voices band right under the gallery of moments (the same tint, as on /av) joins it: the
	// gallery is marked `data-joined` and the voices band adds no top space (both ids are here).
	const voicesJoined = $derived.by(() => {
		const ids = new Set<string>();
		let prev: Block | undefined;
		for (const b of blocks) {
			if (b.hidden || (b.type === 'voices' && !b.items.some((v) => v.quote.trim()))) continue;
			if (b.type === 'voices' && prev?.type === 'moments' && prev.layout === 'gallery')
				ids.add(b.id).add(prev.id);
			prev = b;
		}
		return ids;
	});

	const segments = $derived.by(() => {
		const out: Segment[] = [];
		for (const b of blocks) {
			if (b.hidden || (b.type === 'voices' && !b.items.some((v) => v.quote.trim()))) continue;
			// Subsplash's sermons draw only while the feed is on and has read something: no gap otherwise.
			if (b.type === 'sermons' && !live.subsplash) continue;
			// With the feed on, the live stage already carries the recent services as its selector
			// (step 8 of the public lift), so a stored page's separate sermons block would repeat it.
			if (b.type === 'sermons' && live.subsplash?.sermons.length && stageHasRecent) continue;
			// The numbers band needs a row it can fill; with nothing loaded it leaves no gap.
			if (b.type === 'figures' && !figureRows(b, live).length) continue;
			if (handedOver.has(b.id)) continue;
			if (bleeds(b)) {
				out.push({ kind: 'bleed', block: b });
				continue;
			}
			// A self-spaced section and a plain one never share a frame: the plain one keeps the frame's
			// padding, the self-spaced one its own band.
			let seg = out.at(-1);
			// (The bench pads itself inside a flush frame, so it joins whichever frame it meets.)
			const flush = selfSpaced(b);
			const adapts = b.type === 'bench';
			if (seg?.kind !== 'wrap' || (!adapts && seg.runs.length > 0 && !!seg.flush !== flush))
				out.push((seg = { kind: 'wrap', runs: [] }));
			if (flush) seg.flush = true;
			const run = seg.runs.at(-1);
			if (!spans(b)) seg.runs.push({ kind: 'one', block: b });
			else if (run?.kind === 'dash') run.blocks.push(b);
			else seg.runs.push({ kind: 'dash', blocks: [b] });
		}
		return out;
	});
</script>

{#snippet one(block: Block)}
	{#if block.type === 'hero'}
		<HeroBlock {block} />
	{:else if block.type === 'jobCards'}
		<JobCardsBlock {block} />
	{:else if block.type === 'openRoles'}
		<OpenRolesBlock {block} roles={live.roles ?? []} bench={live.bench ?? []} />
	{:else if block.type === 'thisSunday'}
		<ThisSundayBlock {block} />
	{:else if block.type === 'photo'}
		<PhotoBlock {block} />
	{:else if block.type === 'text'}
		<TextBlock {block} />
	{:else if block.type === 'steps' && block.variant === 'faq'}
		<StepsFaq {block} line={faqLine.get(block.id)} {live} />
	{:else if block.type === 'steps'}
		<StepsBlock {block} />
	{:else if block.type === 'quote'}
		<QuoteBlock {block} />
	{:else if block.type === 'cta'}
		<CtaBlock {block} />
	{:else if block.type === 'tryForm'}
		<TryFormBlock {block} form={live.form} job={live.job} shadowSunday={live.shadowSunday} />
	{:else if block.type === 'video'}
		<VideoBlock {block} />
	{:else if block.type === 'news'}
		<NewsBlock {block} />
	{:else if block.type === 'verse'}
		<VerseBlock {block} />
	{:else if block.type === 'guides'}
		<GuidesBlock {block} />
	{:else if block.type === 'deskTour'}
		<DeskTourBlock {block} />
	{:else if block.type === 'gallery'}
		<GalleryBlock {block} />
	{:else if block.type === 'signIn'}
		<SignInBlock {block} />
	{:else if block.type === 'moments'}
		<MomentsBlock {block} joined={voicesJoined.has(block.id)} />
	{:else if block.type === 'manifesto'}
		<ManifestoBlock {block} />
	{:else if block.type === 'statement'}
		<StatementBlock {block} />
	{:else if block.type === 'hubPreview'}
		<HubPreviewBlock {block} />
	{:else if block.type === 'voices'}
		<VoicesBlock {block} joined={voicesJoined.has(block.id)} />
	{:else if block.type === 'bench'}
		<BenchBlock {block} bench={live.bench ?? []} photos={benchPhotos} />
	{:else if block.type === 'figures'}
		<FiguresBlock {block} {live} />
	{:else if block.type === 'shadowSundays'}
		<ShadowSundaysBlock {block} sundays={live.sundays ?? []} />
	{:else if block.type === 'controlRoom'}
		<ControlRoomBlock {block} bench={live.bench ?? []} />
	{:else if block.type === 'firstSunday'}
		<FirstSundayBlock {block} sundays={live.sundays ?? []} />
	{:else if block.type === 'portfolio'}
		<PortfolioBlock {block} />
	{:else if block.type === 'filmStrip'}
		<FilmStripBlock {block} />
	{:else if block.type === 'jobPair'}
		<JobPairBlock {block} />
	{:else if block.type === 'lineups'}
		<LineupsBlock {block} />
	{:else if block.type === 'runningOrder'}
		<RunningOrderBlock {block} />
	{:else if block.type === 'perks'}
		<PerksBlock {block} />
	{:else if block.type === 'liveStage'}
		<LiveStageBlock {block} feed={live.subsplash} />
	{:else if block.type === 'teams'}
		<TeamsBlock {block} />
	{:else if block.type === 'sermons' && live.subsplash}
		<SermonsBlock {block} feed={live.subsplash} />
	{/if}
{/snippet}

{#each segments as seg, i (i)}
	{#if seg.kind === 'bleed'}
		{@render one(seg.block)}
	{:else}
		<div class="page-wrap" data-rhythm={seg.flush ? 'flush' : 'sections'} use:scrollReveal>
			{#each seg.runs as run, j (j)}
				{#if run.kind === 'one'}
					{@render one(run.block)}
				{:else}
					<div class="dash">
						{#each run.blocks as b (b.id)}
							{@render one(b)}
						{/each}
					</div>
				{/if}
			{/each}
		</div>
	{/if}
{/each}
