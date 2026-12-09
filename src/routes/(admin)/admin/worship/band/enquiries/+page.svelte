<script lang="ts">
	// The band's sign-up board: the AV board's own page, fed the band sign-ups only.
	import type { ComponentProps } from 'svelte';
	import Board from '../../../enquiries/+page.svelte';
	import type { PageProps } from './$types';

	let { data, form, params }: PageProps = $props();
	type BoardProps = ComponentProps<typeof Board>;
</script>

<Board
	data={data as unknown as BoardProps['data']}
	form={form as unknown as BoardProps['form']}
	{params}
/>
