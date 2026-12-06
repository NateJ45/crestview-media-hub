<script lang="ts">
	import AdminHeader from '../../AdminHeader.svelte';
	import LinkedChildren from '#lib/components/admin/LinkedChildren.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<AdminHeader
	title="Linked children"
	lede="A guardian asked for their child to be linked, so the guardian gets the child's emails and can look at their hub."
	status="{data.asks.length} waiting, {data.linked.length} linked"
	back={{ href: '/admin/people', label: 'Everyone' }}
/>

<LinkedChildren {data} {form} />
