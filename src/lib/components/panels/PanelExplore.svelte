<script lang="ts">
	// A panel trainer, Explore mode (DESIGN.md "Panel trainers"): the panel drawn from its data,
	// with a control's words beside it (below it on a phone) when you press or focus one. The
	// group chooser is a select (never a pill strip) and dims the drawing outside the group; the
	// list of controls is the keyboard path and shows the chosen group. "Rotate in 3D" swaps the
	// flat drawing for the 3D view of the same panel; both pick controls the same way.
	import { Button, Field } from '#lib/components/ui/index.js';
	import { CHECKING_CHIP } from '#lib/trainers.js';
	import { controlOf, controlsByGroup, groupOf, type Panel } from '#lib/panels/index.js';
	import { appear } from '#lib/motion.js';
	import Panel3D from './Panel3D.svelte';
	import PanelFigure from './PanelFigure.svelte';
	import PanelList from './PanelList.svelte';

	let {
		panel,
		start = null,
		checked
	}: { panel: Panel; start?: string | null; checked: boolean } = $props();

	// Opens on the control a link names (`?c=`), else the first.
	// svelte-ignore state_referenced_locally
	let selected = $state<string>(
		start && controlOf(panel, start) ? start : (panel.controls[0]?.id ?? '')
	);
	let only = $state('');
	let three = $state(false);
	let fallback = $state('');

	const control = $derived(controlOf(panel, selected));
	const group = $derived(control ? groupOf(panel, control.group) : undefined);
	const dim = $derived<ReadonlySet<string> | null>(
		only ? new Set(panel.controls.filter((c) => c.group === only).map((c) => c.id)) : null
	);
	const options = $derived([
		{ value: '', label: 'All controls' },
		...controlsByGroup(panel).map((g) => ({ value: g.group.id, label: g.group.label }))
	]);

	function pick(id: string) {
		selected = id;
	}
	const sections = [
		{ key: 'what', head: 'What it does' },
		{ key: 'sunday', head: 'On a Sunday' },
		{ key: 'wrong', head: 'When it looks wrong' }
	] as const;
</script>

<div class="explore">
	<div class="stage">
		<div class="bar">
			<div class="grp">
				<Field type="select" label="Show" id="panel-group" bind:value={only} {options} />
			</div>
			<Button
				variant="secondary"
				aria-pressed={three}
				onclick={() => {
					fallback = '';
					three = !three;
				}}
			>
				{three ? 'Back to the flat drawing' : 'Rotate in 3D'}
			</Button>
		</div>
		{#if three}
			<Panel3D
				{panel}
				{selected}
				onpick={pick}
				onfallback={(why) => {
					three = false;
					fallback = why;
				}}
			/>
		{:else}
			<PanelFigure {panel} {selected} {dim} onpick={pick} />
		{/if}
		{#if fallback}<p class="note" role="status">{fallback}</p>{/if}
		<p class="fine">
			{panel.kind}. This is a simplified drawing of the panel, not a photograph.
		</p>
	</div>

	<aside class="words" aria-labelledby="panel-words-head" aria-live="polite">
		{#if control}
			{#key control.id}
				<div in:appear>
					<p class="readout">{group?.label}</p>
					<h2 id="panel-words-head">{control.label}</h2>
					<dl>
						{#each sections as s (s.key)}
							<div>
								<dt>{s.head}</dt>
								<dd>{control.words[s.key]}</dd>
							</div>
						{/each}
					</dl>
				</div>
			{/key}
			{#if !checked}
				<p class="checking">
					{CHECKING_CHIP}: a leader has not yet ticked this panel's words off at the booth.
				</p>
			{/if}
		{/if}
	</aside>

	<div class="all">
		<PanelList {panel} {selected} {only} onpick={pick} />
	</div>
</div>

<style>
	.explore {
		display: grid;
		gap: var(--gutter);
		grid-template-columns: minmax(0, 1fr);
		grid-template-areas: 'stage' 'words' 'all';
	}
	.stage {
		grid-area: stage;
		display: grid;
		gap: var(--s-3);
		min-width: 0;
		align-content: start;
	}
	.words {
		grid-area: words;
	}
	.all {
		grid-area: all;
		min-width: 0;
	}
	@media (min-width: 1024px) {
		.explore {
			grid-template-columns: minmax(0, 1fr) minmax(18rem, 24rem);
			grid-template-areas: 'stage words' 'all all';
		}
		.words {
			align-self: start;
		}
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--s-3);
	}
	.grp {
		min-width: min(100%, 14rem);
	}
	.words {
		min-width: 0;
		padding: var(--card-pad);
		border-radius: var(--r-lg);
		background: var(--card);
		box-shadow: var(--elev-raised);
	}
	.readout {
		margin: 0 0 var(--s-1);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	h2 {
		margin: 0;
		font-size: var(--t-xl);
		line-height: var(--lh-head);
	}
	dl {
		display: grid;
		gap: var(--s-3);
		margin: var(--s-3) 0 0;
	}
	dt {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	dd {
		margin: var(--s-1) 0 0;
		text-wrap: pretty;
	}
	.fine,
	.note,
	.checking {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.checking {
		margin-top: var(--s-3);
		padding-top: var(--s-3);
		border-top: var(--ring-w-1) solid var(--ln);
	}
	.note {
		color: var(--ink);
	}
</style>
