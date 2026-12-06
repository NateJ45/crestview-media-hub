<script lang="ts">
	// A panel trainer (DESIGN.md "Panel trainers"): the shared Academy header, two views as
	// ui/Tabs (Explore, Find it), then the drawing and its words. The address is the mode
	// (`?mode=find`), so the drill's "worth another look" link (`?c=<control>`) opens Explore on
	// that control.
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import PanelExplore from '#lib/components/panels/PanelExplore.svelte';
	import PanelFind from '#lib/components/panels/PanelFind.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { Tabs } from '#lib/components/ui/index.js';
	import { CHECKING_CHIP } from '#lib/trainers.js';
	import { panelCheckedKey } from '#lib/panels/index.js';
	import { page } from '$app/state';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const mode = $derived(page.url.searchParams.get('mode') === 'find' ? 'find' : 'explore');
	const base = $derived(`/my/learn/panels/${data.panel.id}`);
	const items = $derived([
		{ href: base, label: 'Explore' },
		{ href: `${base}?mode=find`, label: 'Find it' }
	]);
	const checked = $derived(!!page.data.settings.checked[panelCheckedKey(data.panel.id)]);
</script>

<Seo title={data.panel.name} noindex />

<div class="page-wrap page-col">
	<AcademyHeader
		current="/my/learn/library"
		title={data.panel.name}
		lede="Look round the panel, rotate it in 3D, then find the control for the job."
		deep
		status={checked ? undefined : CHECKING_CHIP}
	/>
	<Tabs
		{items}
		current={mode === 'find' ? items[1].href : items[0].href}
		stay
		phone="chips"
		label="Ways to use the {data.panel.name.toLowerCase()} trainer"
	/>
	{#if mode === 'find'}
		<PanelFind panel={data.panel} plays={data.plays} {checked} />
	{:else}
		{#key page.url.searchParams.get('c')}
			<PanelExplore panel={data.panel} start={page.url.searchParams.get('c')} {checked} />
		{/key}
	{/if}
</div>
