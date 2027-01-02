<script lang="ts">
	// A panel trainer, Explore mode (DESIGN.md "Panel trainers"): the panel drawn from its data and
	// walked one control at a time (`trainers/PartWalk`: the words, Previous and Next). The group
	// chooser is a select (never a pill strip): it dims the drawing outside the group and keeps the
	// walk and the list to it. The list of controls is the keyboard path. "Rotate in 3D" swaps the
	// flat drawing for the 3D view of the same panel; both pick controls the same way.
	import { Button, Field } from '#lib/components/ui/index.js';
	import { CHECKING_CHIP } from '#lib/trainers.js';
	import { controlOf, controlsByGroup, type Panel } from '#lib/panels/index.js';
	import PartWalk, { type WalkPick } from '../trainers/PartWalk.svelte';
	import Panel3D from './Panel3D.svelte';
	import PanelFigure from './PanelFigure.svelte';
	import PanelList from './PanelList.svelte';

	let {
		panel,
		start = null,
		checked
	}: { panel: Panel; start?: string | null; checked: boolean } = $props();

	let only = $state('');
	let three = $state(false);
	let fallback = $state('');

	const groups = $derived(controlsByGroup(panel));
	const shown = $derived(
		groups.filter((g) => !only || g.group.id === only).flatMap((g) => g.controls)
	);
	const parts = $derived(
		shown.map((c) => ({
			key: c.id,
			name: c.label,
			what: c.words.what,
			sunday: c.words.sunday,
			wrong: c.words.wrong
		}))
	);
	// Opens on the control a link names (`?c=`), else the first.
	// svelte-ignore state_referenced_locally
	const asked = start && controlOf(panel, start) ? start : null;
	// svelte-ignore state_referenced_locally
	const first = asked ?? parts[0].key;
	const dim = $derived<ReadonlySet<string> | null>(only ? new Set(shown.map((c) => c.id)) : null);
	const options = $derived([
		{ value: '', label: 'All controls' },
		...groups.map((g) => ({ value: g.group.id, label: g.group.label }))
	]);

	/** A press on a dimmed control is asking for it, so the chooser lets go of its group. */
	function press(id: string, pick: WalkPick) {
		if (only && controlOf(panel, id)?.group !== only) only = '';
		void pick(id);
	}
</script>

<PartWalk
	{parts}
	lit={first}
	noun="control"
	asked={!!asked}
	end={{ href: `/my/learn/panels/${panel.id}?mode=find`, label: 'Find it' }}
>
	{#snippet picture(lit, pick)}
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
					selected={lit}
					onpick={(id) => press(id, pick)}
					onfallback={(why) => {
						three = false;
						fallback = why;
					}}
				/>
			{:else}
				<PanelFigure {panel} selected={lit} {dim} onpick={(id) => press(id, pick)} />
			{/if}
			{#if fallback}<p class="note" role="status">{fallback}</p>{/if}
			<p class="fine">
				{panel.kind}. This is a simplified drawing of the panel, not a photograph.
				{#if !checked}
					{CHECKING_CHIP}: a leader has not yet ticked this panel's words off at the booth.
				{/if}
			</p>
		</div>
	{/snippet}
	{#snippet list(lit, pick)}
		<PanelList {panel} selected={lit} {only} onpick={(id) => press(id, pick)} />
	{/snippet}
</PartWalk>

<style>
	.stage {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
		align-content: start;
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
	.fine,
	.note {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.note {
		color: var(--ink);
	}
</style>
