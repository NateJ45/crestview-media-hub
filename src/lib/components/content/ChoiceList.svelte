<script lang="ts">
	// A list of big worded choices, each a button with a name and one line of help (which kind
	// of section to add). Never icon-only; every target is at least the standard button height.
	type Choice = { id: string; label: string; help: string };

	let { choices, onpick }: { choices: Choice[]; onpick: (id: string) => void } = $props();
</script>

<ul>
	{#each choices as c (c.id)}
		<li>
			<button type="button" onclick={() => onpick(c.id)}>
				<strong>{c.label}</strong>
				<span>{c.help}</span>
			</button>
		</li>
	{/each}
</ul>

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	button {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		width: 100%;
		min-height: var(--btn-h);
		padding: var(--s-3) var(--s-4);
		border: 1px solid var(--ln2);
		border-radius: var(--r-sm);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition:
			background var(--dur-1) var(--ease-out),
			transform var(--dur-1) var(--ease-out);
	}
	button:hover {
		background: var(--accbg);
	}
	button:active {
		transform: scale(0.99);
	}
	button:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	span {
		color: var(--ink2);
	}
	@media (prefers-reduced-motion: reduce) {
		button {
			transition: none;
		}
		button:active {
			transform: none;
		}
	}
</style>
