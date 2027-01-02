<script lang="ts">
	// The one help door (docs/DESIGN.md "One help door"): fix it now (the panic cards, your job
	// first), look it up (the troubleshooting guides) and report it (the problem form), in that
	// order, then your own reports of the last 30 days. Every "Something's wrong?" in the hub
	// points here and nowhere else. The second half is `panic/StillStuck` (2026-12-05 polish).
	import PanicCards from '#lib/components/panic/PanicCards.svelte';
	import PanicList from '#lib/components/panic/PanicList.svelte';
	import StillStuck from '#lib/components/panic/StillStuck.svelte';
	import { Button, PageHeader } from '#lib/components/ui/index.js';
	import { page } from '$app/state';
	import { onMount, untrack } from 'svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// On a phone an open card takes the screen: the heading and the other layers step back.
	let open = $state(
		untrack(() => (data.deck.cards.some((c) => c.slug === data.start) ? data.start : null))
	);
	// On a wide screen the right half is not left empty: with no ?card= the first card of your own
	// job opens. Not on a phone, where an open card takes the screen. CSS decides at the first paint
	// (`startWide`), the script from then on.
	let wide = $state(false);
	onMount(() => {
		const mq = window.matchMedia('(min-width: 1024px)');
		wide = mq.matches;
		const on = (e: MediaQueryListEvent) => (wide = e.matches);
		mq.addEventListener('change', on);
		return () => mq.removeEventListener('change', on);
	});
	const first = $derived(
		(data.deck.cards.find((c) => c.job && data.deck.jobs.includes(c.job)) ?? data.deck.cards[0])
			?.slug ?? null
	);
	const start = $derived(data.start ?? (wide ? first : null));
	const problemHref = $derived(data.formsInApp ? '/my/problem' : '');
</script>

<svelte:head><title>Something's wrong? · Crestview Media &amp; Worship</title></svelte:head>

{#snippet change()}
	<Button variant="secondary" icon="edit" href="/my/help?view=manage">Change the cards</Button>
{/snippet}

{#if data.manage}
	<div class="page-wrap page-col">
		<PanicList
			cards={data.manage.cards}
			message={form && 'message' in form ? String(form.message) : null}
		/>
	</div>
{:else}
	<div class="page-wrap page-col stack">
		<div class="panic-head" class:away={!!open}>
			<PageHeader
				title="Something's wrong?"
				phoneMenu={data.canEditCards
					? [{ label: 'Change the cards', icon: 'edit', href: '/my/help?view=manage' }]
					: undefined}
				actions={data.canEditCards ? change : undefined}
			/>
		</div>
		<section aria-labelledby="fix-now" class="stack" data-tour="help-fix">
			<h2 id="fix-now" class="visually-hidden">Fix it now</h2>
			<PanicCards
				deck={data.deck}
				{start}
				startWide={data.start ? null : first}
				foldOthers
				dockOutcome
				names
				onselect={(slug) => (open = slug)}
				walkHref={(slug) => `/my/help/walk/${encodeURIComponent(slug)}`}
			/>
		</section>
		<div class="help-layer stack" class:away={!!open}>
			<h2 class="group-band">Still stuck?</h2>
			<StillStuck fixes={data.fixes} reports={data.reports} {problemHref} />
		</div>
	</div>
{/if}
