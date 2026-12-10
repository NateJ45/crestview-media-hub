<script lang="ts">
	// An email address in a table cell: one line, cut with an ellipsis when the column is
	// narrow, the whole address in the tooltip and as the link target.
	let { address }: { address: string } = $props();
</script>

<a class="mail" href="mailto:{address}" title={address}>{address}</a>

<style>
	.mail {
		display: block;
		/* One line the height of a control, so the tap target is never under 24px. */
		line-height: var(--btn-h);
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
