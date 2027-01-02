<script lang="ts">
	// The moment after someone asks to try a Sunday: the panel the form was on, with what they asked
	// for where the form was, who it went to, and the steps that are left.
	import { page } from '$app/state';
	import type { TryFormBlock } from '#lib/blocks/types.js';
	import Seo from '#lib/components/Seo.svelte';
	import TryFormClosing from '#lib/components/blocks/parts/TryFormClosing.svelte';
	import { goneTo, tryReceipt } from '#lib/components/site/helpers.js';
	import { coordinators, creativeLeads, worshipLeads } from '#lib/content/involved.js';
	import { tryPage } from '#lib/content/pages/try.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const ask = $derived(page.url.searchParams);
	const isForm = (b: { type: string }): b is TryFormBlock => b.type === 'tryForm';
	const block = $derived<TryFormBlock>({
		...(data.meta.blocks.find(isForm) ?? tryPage().blocks.find(isForm)!),
		title: "Thank you, we've got it",
		lede: `${goneTo(ask.get('job'), {
			av: page.data.coordinators ?? coordinators,
			creative: page.data.settings?.creativeLeads ?? creativeLeads,
			worship: page.data.settings?.worshipLeads ?? worshipLeads
		})} If Sunday comes first, say hello after any service.`
	});
</script>

<Seo title="Thank you" noindex />

<TryFormClosing {block} sent={tryReceipt(ask.get('job'), ask.get('sunday')) ?? []} />
