<script lang="ts">
	// Sign in: "This is a shared computer" (session.shared, README "Accounts"), drawn for the
	// navy stage: a 28px box in a 44px row, white when ticked.
	import Icon from '#lib/components/Icon.svelte';

	let { checked = $bindable(false) }: { checked?: boolean } = $props();
</script>

<label class="chk tap">
	<input type="checkbox" name="shared" value="yes" bind:checked />
	<span class="box" aria-hidden="true"><Icon name="check" size={20} stroke={3} /></span>
	<span class="chk-words">
		<span class="chk-title">This is a shared computer</span>
		<span class="chk-hint">
			At church or a library. You'll be signed out when the browser closes.
		</span>
	</span>
</label>

<style>
	.chk {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--tap);
		cursor: pointer;
		color: var(--pub-on-stage);
	}
	.chk input {
		position: absolute;
		opacity: 0;
		inset: 0;
		margin: 0;
		cursor: pointer;
	}
	.chk .box {
		flex: none;
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: var(--r-sm);
		box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--pub-on-stage) 70%, transparent); /* raw-ok: ring or edge in a per-element colour or width; no ring token takes a colour (reported for wave 2) */
		color: transparent;
		transition:
			background-color var(--dur-2) var(--ease-out),
			color var(--dur-2) var(--ease-out);
	}
	.chk:has(input:checked) .box {
		background: var(--pub-on-stage);
		color: var(--pub-stage);
		box-shadow: none;
	}
	.chk:has(input:focus-visible) {
		outline: 3px solid var(--pub-on-stage);
		outline-offset: 4px;
		border-radius: var(--r-sm);
	}
	.chk-words {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
	}
	.chk-title {
		font-weight: var(--w-semi);
	}
	.chk-hint {
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		color: var(--pub-quiet-on-stage);
	}
	@media (prefers-reduced-motion: reduce) {
		.chk .box {
			transition: none;
		}
	}
</style>
