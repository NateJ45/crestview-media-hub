<script lang="ts">
	// "Try a Sunday" enquiries as a board: New, Contacted, Tried a Sunday, Joined, and a folded
	// "Not going ahead". Drag a card, or use its Move menu. A card shows the name, what they
	// are interested in and when; the contact details are only in the panel a card opens.
	// Moving never emails anyone, and any column can go to any other, so a move happens at
	// once with Undo in a toast. Above the board: how many are joined or closed (a meter with
	// words) and an All or Mine choice (Mine = cards you last moved; a card has no other owner).
	import EnquiryCard from '#lib/components/admin/EnquiryCard.svelte';
	import JoinLink, { copyJoinLink } from '#lib/components/admin/JoinLink.svelte';
	import { onMount } from 'svelte';
	import EnquiryPanel from '#lib/components/admin/EnquiryPanel.svelte';
	import SignupSteps from '#lib/components/admin/SignupSteps.svelte';
	import BoardBar from '#lib/components/admin/BoardBar.svelte';
	import { Button, EmptyState, Menu, Segmented, StageBoard } from '#lib/components/ui/index.js';
	import { invalidateAll } from '$app/navigation';
	import { postMove } from '#lib/stage-board-client.js';
	import type { Stage } from '#lib/stage-board.js';
	import AdminHeader from '../AdminHeader.svelte';
	import { fmtAgo, fmtStamp } from '../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	type Card = (typeof data.enquiries)[number];

	const stages: Stage[] = [
		{ id: 'new', label: 'New', sem: 'stage-new', hint: 'Waiting for a first reply' },
		{
			id: 'contacted',
			label: 'Contacted',
			sem: 'stage-contacted',
			hint: 'A leader has replied'
		},
		{
			id: 'tried',
			label: 'Tried a Sunday',
			sem: 'stage-tried',
			hint: 'Came and saw the team'
		},
		{ id: 'joined', label: 'Joined', sem: 'stage-joined', hint: 'On the team now' },
		{
			id: 'closed',
			label: 'Not going ahead',
			collapsed: true,
			sem: 'stage-closed',
			hint: 'Not now, or no reply'
		}
	];
	const stageWord = (id: string) => stages.find((s) => s.id === id)?.label ?? id;
	const now = Date.now();

	let stepsOpen = $state(false);
	// Under 720px (the board's own phone width) the header keeps the title and two small
	// controls: an info button and a menu holding "Copy join link". Cards show one to-do line.
	let narrow = $state(false);
	onMount(() => {
		const mq = window.matchMedia('(max-width: 719.98px)');
		const set = () => (narrow = mq.matches);
		set();
		mq.addEventListener('change', set);
		return () => mq.removeEventListener('change', set);
	});
	// The whole board as it shows (a move counts at once), for the meter.
	let shown = $state<Card[]>([]);
	let moved = $state<string[]>([]);
	let who = $state('all');
	const isMine = (c: Card) => c.mine || moved.includes(c.id);
	const done = $derived(shown.filter((c) => c.stage === 'joined' || c.stage === 'closed').length);
	const save = async (c: Card, to: string) => {
		await postMove('?/move', { id: c.id, stage: to });
		if (!moved.includes(c.id)) moved = [...moved, c.id];
	};

	// The open record follows the data, so a move made from the panel shows in it at once.
	let selectedId = $state<Card['id'] | null>(null);
	const selected = $derived(data.enquiries.find((c) => c.id === selectedId) ?? null);
	let panel = $state(false);
	const open = (c: Card) => {
		selectedId = c.id;
		panel = true;
	};
	// The panel's own buttons: the same move the card menu makes, then the board reads it back.
	let moving = $state(false);
	let moveProblem = $state('');
	const nextOf = (id: string) => stages[stages.findIndex((s) => s.id === id) + 1];
	async function moveSelected(to: string) {
		if (!selected) return;
		moving = true;
		moveProblem = '';
		try {
			await save(selected, to);
			await invalidateAll();
		} catch (e) {
			moveProblem = e instanceof Error ? e.message : 'That did not save.';
		}
		moving = false;
	}
</script>

<AdminHeader>
	{#snippet actions()}
		{#if narrow}
			<!-- One menu on a phone: an info button's tip covered the words above it. -->
			<span data-tour="join-link">
				<Menu
					icon="more"
					label="More"
					items={[
						{ label: 'What happens when someone signs up', onselect: () => (stepsOpen = true) },
						{ label: 'Copy join link', onselect: copyJoinLink }
					]}
				/>
			</span>
		{:else}
			<Button variant="quiet" size="sm" icon="info" onclick={() => (stepsOpen = true)}>
				What happens when someone signs up
			</Button>
			<JoinLink variant="primary" />
		{/if}
	{/snippet}
</AdminHeader>

<SignupSteps bind:open={stepsOpen} emailOn={data.emailOn} />
{#if data.enquiries.length}
	<BoardBar
		label="Enquiries dealt with"
		value={done}
		max={shown.length || data.enquiries.length}
		unit="joined or closed"
	>
		<Segmented
			name="enquiry-who"
			legend="Which enquiries to show"
			options={[
				{ value: 'all', label: 'All' },
				{ value: 'mine', label: 'Mine' }
			]}
			bind:value={who}
		/>
	</BoardBar>
{/if}

<StageBoard
	tour="enquiry-board"
	label="Try a Sunday enquiries"
	{stages}
	cards={data.enquiries}
	undo
	fit
	cardLabel={(c: Card) => c.name}
	cardmenu={(c: Card) => [[{ label: 'Open', icon: 'arrow-right', onselect: () => open(c) }]]}
	onmove={save}
	onshown={(all: Card[]) => (shown = all)}
	filter={who === 'mine' ? isMine : undefined}
>
	{#snippet card(c: Card)}
		<EnquiryCard
			name={c.name}
			job={c.job}
			ago={c.when ? fmtAgo(c.when, now) : ''}
			emailed={c.emailed}
			todo={c.stage === 'tried' || c.stage === 'joined' ? c.todo : null}
			short={narrow}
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
		id={String(selected.id)}
		name={selected.name}
		contact={selected.contact}
		question={selected.question}
		job={selected.job}
		asked={fmtStamp(selected.when)}
		stage={stageWord(selected.stage)}
		movedBy={selected.movedBy
			? `${selected.movedBy}${selected.movedAt ? `, ${fmtStamp(selected.movedAt)}` : ''}`
			: ''}
		emailed={selected.emailed}
		todo={selected.stage === 'tried' || selected.stage === 'joined' ? selected.todo : null}
		plan={selected.plan}
		suggested={selected.suggested}
		firstSunday={data.firstSunday}
		bring={selected.stage === 'joined' ? selected.bring : null}
		next={selected.stage === 'joined' || selected.stage === 'closed'
			? null
			: nextOf(selected.stage)}
		closed={selected.stage === 'closed'}
		busy={moving}
		problem={moveProblem}
		onmove={moveSelected}
	/>
{/if}
