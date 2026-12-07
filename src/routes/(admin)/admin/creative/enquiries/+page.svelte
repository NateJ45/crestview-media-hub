<script lang="ts">
	// The Creative desk's enquiry board: the AV board's own page, fed this desk's cards only.
	import type { ComponentProps } from 'svelte';
	import Board from '../../enquiries/+page.svelte';
	import type { PageProps } from './$types';

	let { data, form, params }: PageProps = $props();
	type BoardProps = ComponentProps<typeof Board>;
</script>

<Board
	data={data as unknown as BoardProps['data']}
	form={form as unknown as BoardProps['form']}
	{params}
/>
