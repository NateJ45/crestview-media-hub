<script lang="ts">
	// The editor is rebuilt for each guide: after "Create the guide" the address changes from
	// /new to the new guide's id, and a kept component would still hold the empty start state.
	import { editorKey } from '#lib/wiki/drafts.js';
	import GuideEditor from './GuideEditor.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

{#key editorKey(data.page)}
	<GuideEditor {data} {form} />
{/key}
