<script lang="ts">
	import PanicEditor from '#lib/components/panic/PanicEditor.svelte';
	import { PageHeader } from '#lib/components/ui/index.js';
	import type { PanicProblems } from '#lib/panic.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const heading = $derived(data.slug === 'new' ? 'New help card' : data.card.title);
</script>

<svelte:head><title>{heading} · Hub settings · Crestview Media &amp; Worship</title></svelte:head>

<PageHeader title={heading} back={{ href: '/my/help?view=manage', label: 'Help cards' }} />

{#key `${data.slug}|${data.expected}`}
	<PanicEditor
		card={data.card}
		draft={data.draft}
		expected={data.expected}
		guides={data.guides}
		gear={data.gear}
		documents={data.documents}
		problems={((form && 'problems' in form && form.problems) || {}) as PanicProblems}
		message={form?.message ?? (data.saved ? 'Saved. Operators see this version now.' : null)}
		bad={!!form}
	/>
{/key}
