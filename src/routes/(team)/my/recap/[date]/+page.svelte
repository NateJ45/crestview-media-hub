<script lang="ts">
	import RecapOwn from '#lib/components/recap/RecapOwn.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { PageHeader } from '#lib/components/ui/index.js';
	import { longDate } from '#lib/team.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<Seo title="Your Sunday" noindex />

<div class="page-wrap page-col">
	<PageHeader
		title="Your Sunday"
		sem="this-sunday"
		lede="{longDate(data.part.date)}. Your part only; nobody else sees this page as you."
		back={{ href: '/my/for-you', label: 'For you' }}
	/>
	<RecapOwn part={data.part} earlier={data.earlier} recentThanks={data.recentThanks} />
</div>
