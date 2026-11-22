<script lang="ts">
	// A person's initial on a tint. Always sits beside the person's name (then it is
	// decorative); pass `label` only where no name is shown, and it gets that accessible name.
	import { initialOf } from './data-table.js';

	let { name, size = 40, label }: { name: string; size?: 32 | 40 | 56; label?: string } = $props();
</script>

<span
	class="av s{size}"
	role={label ? 'img' : undefined}
	aria-label={label}
	aria-hidden={label ? undefined : 'true'}
>
	{initialOf(name)}
</span>

<style>
	.av {
		flex-shrink: 0;
		display: inline-grid;
		place-items: center;
		border-radius: var(--r-pill);
		background: var(--accbg);
		color: var(--acc);
		font-weight: 700;
		line-height: 1;
		user-select: none;
	}
	.s32 {
		width: 32px;
		height: 32px;
		font-size: var(--t-sm);
	}
	.s40 {
		width: 40px;
		height: 40px;
		font-size: var(--t-base);
	}
	.s56 {
		width: 56px;
		height: 56px;
		font-size: var(--t-lg);
	}
</style>
