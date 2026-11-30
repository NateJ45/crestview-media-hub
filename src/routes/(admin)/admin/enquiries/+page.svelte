<script lang="ts">
	// "Try a Sunday" enquiries as a board: New, Contacted, Tried a Sunday, Joined, and a folded
	// "Not going ahead". Drag a card, or use its Move menu. A card shows the name, what they
	// are interested in and when; the contact details are only in the panel a card opens.
	// Moving never emails anyone, and any column can go to any other, so a move happens at
	// once with Undo in a toast.
	import EnquiryCard from '#lib/components/admin/EnquiryCard.svelte';
	import JoinLink from '#lib/components/admin/JoinLink.svelte';
	import EnquiryPanel from '#lib/components/admin/EnquiryPanel.svelte';
	import SignupSteps from '#lib/components/admin/SignupSteps.svelte';
	import { Button, EmptyState, StageBoard } from '#lib/components/ui/index.js';
	import { postMove } from '#lib/stage-board-client.js';
	import type { Stage } from '#lib/stage-board.js';
	import AdminHeader from '../AdminHeader.svelte';
	import { fmtAgo, fmtStamp } from '../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	type Card = (typeof data.enquiries)[number];

	const stages: Stage[] = [
		{ id: 'new', label: 'New', sem: 'stage-new' },
		{ id: 'contacted', label: 'Contacted', sem: 'stage-contacted' },
		{ id: 'tried', label: 'Tried a Sunday', sem: 'stage-tried' },
		{ id: 'joined', label: 'Joined', sem: 'stage-joined' },
		{ id: 'closed', label: 'Not going ahead', collapsed: true, sem: 'stage-closed' }
	];
	const stageWord = (id: string) => stages.find((s) => s.id === id)?.label ?? id;
	const now = Date.now();

	let stepsOpen = $state(false);
	let selected = $state<Card | null>(null);
	let panel = $state(false);
	const open = (c: Card) => {
		selected = c;
		panel = true;
	};
</script>

<AdminHeader>
	{#snippet actions()}
		<Button variant="quiet" size="sm" icon="info" onclick={() => (stepsOpen = true)}>
			What happens when someone signs up
		</Button>
		<JoinLink variant="primary" />
	{/snippet}
</AdminHeader>

<SignupSteps bind:open={stepsOpen} emailOn={data.emailOn} />

<StageBoard
	tour="enquiry-board"
	label="Try a Sunday enquiries"
	{stages}
	cards={data.enquiries}
	undo
	cardLabel={(c: Card) => c.name}
	onmove={(c: Card, to: string) => postMove('?/move', { id: c.id, stage: to })}
>
	{#snippet card(c: Card)}
		<EnquiryCard
			name={c.name}
			job={c.job}
			ago={c.when ? fmtAgo(c.when, now) : ''}
			emailed={c.emailed}
			todo={c.stage === 'tried' || c.stage === 'joined' ? c.todo : null}
			onopen={() => open(c)}
		/>
	{/snippet}
	{#snippet nothingYet()}
		<EmptyState compact title="No enquiries yet" icon="mail">
			When someone fills in the Try a Sunday form, they appear here.
		</EmptyState>
	{/snippet}
</StageBoard>

{#if selected}
	<EnquiryPanel
		bind:open={panel}
		name={selected.name}
		contact={selected.contact}
		job={selected.job}
		asked={fmtStamp(selected.when)}
		stage={stageWord(selected.stage)}
		movedBy={selected.movedBy
			? `${selected.movedBy}${selected.movedAt ? `, ${fmtStamp(selected.movedAt)}` : ''}`
			: ''}
		emailed={selected.emailed}
		todo={selected.stage === 'tried' || selected.stage === 'joined' ? selected.todo : null}
	/>
{/if}
