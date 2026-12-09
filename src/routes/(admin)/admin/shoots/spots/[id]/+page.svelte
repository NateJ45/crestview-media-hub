<script lang="ts">
	import ShotEditor from '#lib/components/creative/ShotEditor.svelte';
	import { PageHeader } from '#lib/components/ui/index.js';
	import { spotMapHref, spotsListHref } from '#lib/shot-spots.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const f = $derived(
		form as {
			message?: string;
			problems?: Record<string, string>;
			spotProblems?: Record<string, string>;
		} | null
	);
</script>

<svelte:head><title>{data.title} · Lead · Crestview Media &amp; Worship</title></svelte:head>

<div class="adm-col">
	<!-- Keyed so a first save (new to its id) starts the editor on the stored copy. The editor
	     draws the header so Save is the header's one job (docked on a phone). -->
	{#key data.map.id}
		<ShotEditor
			map={data.map}
			rooms={data.rooms}
			taken={data.taken}
			picker={data.picker}
			problem={f?.message ?? null}
			mapProblems={f?.problems ?? {}}
			spotProblems={f?.spotProblems ?? {}}
		>
			{#snippet header(save)}
				<PageHeader
					title={data.title}
					lede="Pin where to stand for photos and video, and mark the areas to keep clear. Places only: never a person's name."
					back={{ href: '/admin/shoots', label: 'Shoots' }}
					sem="shoots"
					primary={save}
					menu={data.map.id
						? [
								{
									label: 'See it as the team does',
									href: spotMapHref(data.map.id),
									icon: 'external'
								}
							]
						: [{ label: 'All spot maps', href: spotsListHref, icon: 'list' }]}
				/>
			{/snippet}
		</ShotEditor>
	{/key}
</div>
