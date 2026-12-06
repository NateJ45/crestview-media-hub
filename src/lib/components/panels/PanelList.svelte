<script lang="ts">
	// Every control of a panel, grouped as the panel groups them: the keyboard and screen-reader
	// path, and a complete alternative to the drawing and the 3D view (WCAG 2.2, 2.5.7). Arrow keys
	// move through the buttons; Enter or Space picks one.
	import Icon from '../Icon.svelte';
	import { controlsByGroup, type Panel } from '#lib/panels/index.js';

	let {
		panel,
		selected = null,
		ringed = [],
		mine = null,
		only = '',
		disabled = false,
		heading = 'Controls',
		onpick
	}: {
		panel: Panel;
		selected?: string | null;
		/** Right answers, marked "This one" (Find it, after a pick). */
		ringed?: readonly string[];
		/** The pick that was not the one, marked "Your pick". */
		mine?: string | null;
		/** Show only this group (empty: all). */
		only?: string;
		disabled?: boolean;
		heading?: string;
		onpick: (id: string) => void;
	} = $props();

	const groups = $derived(controlsByGroup(panel).filter((g) => !only || g.group.id === only));
	let host = $state<HTMLElement>();

	function keys(e: KeyboardEvent) {
		const btns = [...(host?.querySelectorAll<HTMLButtonElement>('button[data-control]') ?? [])];
		const i = btns.indexOf(document.activeElement as HTMLButtonElement);
		if (i < 0) return;
		const moves: Record<string, number> = {
			ArrowDown: i + 1,
			ArrowRight: i + 1,
			ArrowUp: i - 1,
			ArrowLeft: i - 1,
			Home: 0,
			End: btns.length - 1
		};
		const to = moves[e.key];
		if (to === undefined) return;
		e.preventDefault();
		btns[(to + btns.length) % btns.length]?.focus();
	}
</script>

<section class="list" aria-labelledby="panel-list-head">
	<h2 id="panel-list-head" class="list-head">{heading}</h2>
	<p class="fine">Every control is here. Arrow keys move through the list.</p>
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="groups" bind:this={host} onkeydown={keys}>
		{#each groups as g (g.group.id)}
			<div class="group" role="group" aria-labelledby="panel-group-{g.group.id}">
				<h3 id="panel-group-{g.group.id}">{g.group.label}</h3>
				<ul>
					{#each g.controls as c (c.id)}
						{@const shown = ringed.includes(c.id)}
						<li>
							<button
								type="button"
								data-control={c.id}
								class:cur={selected === c.id}
								class:shown
								class:mine={mine === c.id}
								aria-current={selected === c.id ? 'true' : undefined}
								{disabled}
								onclick={() => onpick(c.id)}
							>
								<span class="name">{c.label}</span>
								{#if shown}
									<span class="mark"><Icon name="check" size={14} />This one</span>
								{:else if mine === c.id}
									<span class="mark">Your pick</span>
								{/if}
							</button>
						</li>
					{/each}
				</ul>
			</div>
		{/each}
	</div>
</section>

<style>
	.list {
		min-width: 0;
		padding: var(--card-pad);
		border-radius: var(--r-lg);
		background: var(--card);
		box-shadow: var(--elev-raised);
		container-type: inline-size;
	}
	.list-head {
		margin: 0;
		font-size: var(--t-lg);
		line-height: var(--lh-head);
	}
	.fine {
		margin: var(--s-1) 0 var(--s-3);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.groups {
		display: grid;
		gap: var(--s-3);
	}
	@container (min-width: 36rem) {
		.groups {
			grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
			align-items: start;
		}
	}
	h3 {
		margin: 0 0 var(--s-1);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	button {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		width: 100%;
		min-height: var(--row-list);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: none;
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	button:hover:not(:disabled) {
		background: var(--sf2);
	}
	button:disabled {
		cursor: default;
		color: var(--ink2);
	}
	button:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	button.cur,
	button.shown {
		background: var(--accbg);
		box-shadow: inset 3px 0 0 var(--acc);
		font-weight: var(--w-semi);
	}
	button.mine {
		box-shadow: var(--ring-firm);
	}
	.mark {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		flex: none;
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
</style>
