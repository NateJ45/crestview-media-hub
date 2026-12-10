<script lang="ts">
	// A field card (docs/REFERENCE.md "Field cards"): the view lives in components/creative/FieldCardView.
	import FieldCardView from '#lib/components/creative/FieldCardView.svelte';

	let { data, form } = $props();
</script>

<svelte:head><title>{data.title} · Crestview Media &amp; Worship</title></svelte:head>

<FieldCardView {data} {form} />
