<script lang="ts">
	// To-dos (DESIGN.md "Team to-dos"): the page is `team/TodoDesk`, a table from 1024px and rows
	// below it. Its actions and loads are in +page.server.ts and are unchanged.
	import TodoDesk from '#lib/components/team/TodoDesk.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<TodoDesk {data} {form} />
