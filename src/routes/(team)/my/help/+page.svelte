<script lang="ts">
	// The one help door (docs/DESIGN.md "One help door"): fix it now (the panic cards, your job
	// first), look it up (the troubleshooting guides) and report it (the problem form), in that
	// order, then your own reports of the last 30 days. Every "Something's wrong?" in the hub
	// points here and nowhere else.
	import PanicCards from '#lib/components/panic/PanicCards.svelte';
	import { Card, ListRow, PageHeader, StatusChip } from '#lib/components/ui/index.js';
	import { FAULT_STATE_WORDS, type FaultState } from '#lib/faults.js';
	import { CHURCH_TZ } from '#lib/service-status.js';
	import { TROUBLESHOOTING_HREF } from '#lib/team-morning.js';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// On a phone an open card takes the screen: the heading and the other layers step back.
	let open = $state<string | null>(null);
	// On a wide screen the right half is not left empty: with no ?card= the first card of your own
	// job opens. Not on a phone, where an open card takes the screen. Decided after mount.
	let wide = $state(false);
	onMount(() => {
		const mq = window.matchMedia('(min-width: 1024px)');
		wide = mq.matches;
		const on = (e: MediaQueryListEvent) => (wide = e.matches);
		mq.addEventListener('change', on);
		return () => mq.removeEventListener('change', on);
	});
	const start = $derived(
		data.start ??
			(wide
				? (
						data.deck.cards.find((c) => c.job && data.deck.jobs.includes(c.job)) ??
						data.deck.cards[0]
					)?.slug
				: null) ??
			null
	);
	const problemHref = $derived(data.formsInApp ? '/my/problem' : page.data.settings.problemFormUrl);

	// "Your reports": calm words for where each one stands, never red.
	const stateTone: Record<FaultState, 'neutral' | 'info'> = {
		new: 'neutral',
		looking: 'info',
		fixed: 'neutral'
	};
	const sentOn = (iso: string) =>
		new Date(iso).toLocaleDateString('en-US', {
			weekday: 'short',
			month: 'short',
			day: 'numeric',
			timeZone: CHURCH_TZ
		});
</script>

<svelte:head><title>Something's wrong · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col stack">
	<div class="panic-head" class:away={!!open}>
		<PageHeader
			title="Something's wrong"
			lede="Fix it now, look it up, or tell us about it afterwards."
		/>
	</div>
	<section aria-labelledby="fix-now" class="stack" data-tour="help-fix">
		<h2 id="fix-now" class="band help-layer" class:away={!!open}>Fix it now</h2>
		<PanicCards
			deck={data.deck}
			{start}
			foldOthers
			dockOutcome
			onselect={(slug) => (open = slug)}
			walkHref={(slug) => `/my/help/walk/${encodeURIComponent(slug)}`}
		/>
	</section>
	<div class="dash help-layer" class:away={!!open}>
		<Card class="s-8 m-12" tour="help-guides" sem="guides" title="Look it up" pad="flush">
			<ul class="ui-list">
				{#each data.fixes as f (f.href)}
					<ListRow title={f.title} href={f.href} sem="act-guide" />
				{/each}
				<ListRow
					title="Every troubleshooting guide"
					meta="Sound, slides, stream, cameras"
					href={TROUBLESHOOTING_HREF}
				/>
			</ul>
		</Card>
		<Card class="s-4 m-12" tour="help-report" sem="act-report" title="Report it" pad="flush">
			<ul class="ui-list">
				<ListRow
					title="Report a problem from Sunday"
					meta="For anything the cards and guides did not fix"
					href={problemHref}
					sem="act-report"
				/>
			</ul>
		</Card>
	</div>
	{#if data.reports.length}
		<div class="dash help-layer" class:away={!!open}>
			<Card class="s-12" title="Your reports, last 30 days" pad="flush">
				<ul class="ui-list">
					{#each data.reports as r (r.id)}
						<ListRow title={r.what} facts={[r.gear, sentOn(r.sentAt)]}>
							{#snippet trailing()}
								<StatusChip
									label={FAULT_STATE_WORDS[r.state]}
									tone={stateTone[r.state]}
									icon={r.state === 'fixed' ? 'check' : undefined}
								/>
							{/snippet}
						</ListRow>
					{/each}
				</ul>
			</Card>
		</div>
	{/if}
</div>
