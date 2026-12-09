<script lang="ts">
	// The youth account's end-of-term review (docs/REFERENCE.md "Social desk", youth account; DESIGN.md
	// "Social desk"). Youth approvers, coordinators and admins. The body is `YouthTermReview`:
	// counts, no list of who made what, no ranking, nothing red.
	import SocialTabs from '#lib/components/social/SocialTabs.svelte';
	import YouthTermReview from '#lib/components/social/YouthTermReview.svelte';
	import { PageHeader } from '#lib/components/ui/index.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const day = (iso: string) =>
		new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
</script>

<svelte:head><title>Term review · Youth social · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap">
	<PageHeader
		title="Term review"
		sem="social-youth"
		status={`${data.term.words}, ${day(data.term.from)} to ${day(data.term.to)}`}
		lede="A look back at the youth account for the review with church leadership."
		back={{ href: '/my/social?account=youth', label: 'Youth board' }}
	/>

	<SocialTabs current="/my/social?account=youth" />

	<YouthTermReview
		term={data.term}
		prev={data.prev}
		next={data.next}
		facts={data.facts}
		words={data.words}
		saved={data.saved}
		textMax={data.textMax}
		message={form && 'message' in form ? (form.message ?? null) : null}
		savedNow={!!(form && 'saved' in form && form.saved)}
	/>
</div>
