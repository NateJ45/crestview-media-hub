<script lang="ts">
	// The panel trainers' list (DESIGN.md "Panel trainers"): the gear the team touches in a service,
	// one card a panel. Each opens its own trainer: look round, rotate it in 3D, then find controls.
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import PanelCards from '#lib/components/panels/PanelCards.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { panelCheckedKey } from '#lib/panels/index.js';
	import { page } from '$app/state';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const panels = $derived(
		data.panels.map((p) => ({ ...p, checked: !!page.data.settings.checked[panelCheckedKey(p.id)] }))
	);
</script>

<Seo title="Panel trainers" noindex />

<div class="page-wrap page-col">
	<AcademyHeader
		current="/my/learn/library"
		title="Panel trainers"
		lede="Look round the gear you touch in a service: what each control does and when you reach for it."
		deep
	/>
	<PanelCards {panels} />
</div>
