<script lang="ts">
	// A number with its label, for dashboard rows (put four in `.grid-stats`).
	// `tone` adds a dot beside the label; the label carries the meaning, not the colour.
	type Tone = 'neutral' | 'ok' | 'warn' | 'bad' | 'sky' | 'sound' | 'pp' | 'stream' | 'cam';

	let {
		label,
		value,
		hint,
		tone = 'neutral',
		href
	}: {
		label: string;
		value: string | number;
		hint?: string;
		tone?: Tone;
		href?: string;
	} = $props();

	const dot: Record<Tone, string | null> = {
		neutral: null,
		ok: 'var(--ok)',
		warn: 'var(--warn)',
		bad: 'var(--bad)',
		sky: 'var(--sky)',
		sound: 'var(--soundsolid)',
		pp: 'var(--ppsolid)',
		stream: 'var(--streamsolid)',
		cam: 'var(--camsolid)'
	};
</script>

<svelte:element this={href ? 'a' : 'div'} {href} class="tile" class:link={!!href}>
	<span class="label">
		{#if dot[tone]}<span class="dot" style:background={dot[tone]} aria-hidden="true"></span>{/if}
		{label}
	</span>
	<span class="value">{value}</span>
	{#if hint}<span class="hint">{hint}</span>{/if}
</svelte:element>

<style>
	.tile {
		display: flex;
		flex-direction: column;
		gap: 2px;
		height: 100%;
		min-width: 0;
		padding: var(--s-4) var(--s-5);
		background: var(--sf);
		border-radius: var(--r-lg);
		box-shadow: var(--e-1);
		color: var(--ink);
		text-decoration: none;
	}
	.link {
		transition:
			box-shadow var(--dur-2) var(--press),
			transform var(--dur-2) var(--press);
	}
	@media (hover: hover) {
		.link:hover {
			box-shadow: var(--e-2);
			transform: translateY(var(--lift));
		}
	}
	.link:active {
		transform: scale(0.98);
	}
	.label {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--ink2);
	}
	.dot {
		width: 10px;
		height: 10px;
		border-radius: var(--r-pill);
		flex-shrink: 0;
	}
	.value {
		font-size: clamp(30px, 2.4vw, 38px);
		font-weight: 700;
		line-height: 1.15;
		letter-spacing: -0.01em;
	}
	.hint {
		font-size: var(--t-sm);
		color: var(--ink3);
	}
</style>
