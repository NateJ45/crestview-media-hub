<script lang="ts">
	// The AV training board for one job (Not yet, Learning, Trained), on Team training
	// (?view=board; DESIGN.md "Team training"). Cards move up only, each move asks first, and a move is a
	// Sunday sign-off that writes the Training tab through the ONE board action on Team training (`boardMove`, over
	// `signOff`, server/training-board.ts): `action` names it, never a second write path.
	import { linkGroup } from '#lib/components/ui/context-menu.svelte.js';
	import { TRAINING_INFO, type TrainingJob } from '#lib/admin-info.js';
	import BoardBar from '#lib/components/admin/BoardBar.svelte';
	import TrainingCard from '#lib/components/admin/TrainingCard.svelte';
	import { ConfirmSheet, Field, StageBoard } from '#lib/components/ui/index.js';
	import { postMove } from '#lib/stage-board-client.js';
	import { boardConfirmLabel, boardMoveEffect, firstName } from '#lib/signoff-words.js';
	import { plural } from '#lib/format.js';
	import { longDate } from '#lib/team.js';
	import type { LearnerNow } from '#lib/training-now.js';
	import type { Snippet } from 'svelte';
	import {
		TRAINING_STAGES,
		canMoveUp,
		stageOfLevel,
		type TrainingStage
	} from '#lib/training-board.js';

	type Row = { name: string } & Partial<Record<TrainingJob, string>>;
	let {
		job,
		training,
		profiles,
		learners,
		signOffSunday,
		action = '?/board',
		viewOnly = false,
		tour = 'training-main',
		tools
	}: {
		job: TrainingJob;
		training: readonly Row[];
		/** Training tab name -> rota name (a move needs the Roster person). */
		profiles: Record<string, string>;
		/** Everybody under way, any job (`learnersNow`): the steps on a card, and who is ready. */
		learners: LearnerNow[];
		signOffSunday: string;
		/** The board action: '?/board' on Team training, '/my/learn/team?/board' elsewhere. */
		action?: string;
		/** Someone who may only read (the pastor): the board is drawn and no card moves. */
		viewOnly?: boolean;
		tour?: string;
		/** The job menu, beside the bar it changes. */
		tools?: Snippet;
	} = $props();

	const jobWord = $derived(TRAINING_INFO[job].job);

	type Card = {
		id: string;
		stage: TrainingStage;
		name: string;
		/** The rota name when the Roster has this person (a move needs it). */
		rota: string | undefined;
		/** Where they are on the path, while they are under way. */
		on: LearnerNow | undefined;
	};
	// Ready first, then the furthest along: whoever needs a leader is at the top of their column.
	const rank = (c: Card) => (c.on?.ready ? 100 : 0) + (c.on?.done ?? 0);
	const cards = $derived<Card[]>(
		training
			.map((t) => {
				const rota = profiles[t.name];
				return {
					id: t.name,
					stage: stageOfLevel(t[job] ?? ''),
					name: t.name,
					rota,
					on: rota ? learners.find((l) => l.person === rota && l.job === job) : undefined
				};
			})
			.sort((a, b) => rank(b) - rank(a))
	);
	// The board as it shows (a move counts at once), for the meter above it. Until the board has said
	// so, it is what the page came with, so the count is true from the first paint.
	let shown = $state<Card[] | null>(null);
	const onBoard = $derived(shown ?? cards);
	const trainedNow = $derived(onBoard.filter((c) => c.stage === 'trained').length);
	const canMove = (c: Card, to: string) =>
		!viewOnly && !!c.rota && canMoveUp(c.stage, to as TrainingStage);

	// Ask first: a move writes the Training tab.
	let ask = $state<{ card: Card; to: string; resolve: (ok: boolean) => void } | null>(null);
	let askOpen = $state(false);
	let sunday = $state('');
	const confirm = (card: Card, to: string) =>
		new Promise<boolean>((resolve) => {
			sunday = signOffSunday;
			ask = { card, to, resolve };
			askOpen = true;
		});
	function answer(ok: boolean) {
		const a = ask;
		ask = null;
		askOpen = false;
		a?.resolve(ok);
	}
	// Esc, the Close handle or a click outside count as "not now".
	$effect(() => {
		if (!askOpen && ask) answer(false);
	});
	// Only moves up to Learning or Trained exist (a move to Not yet is never offered).
	const toStage = $derived(ask?.to === 'learning' || ask?.to === 'trained' ? ask.to : null);
	const toWord = $derived(TRAINING_STAGES.find((s) => s.id === ask?.to)?.label ?? '');
	const sundayWords = (iso: string) =>
		/^\d{4}-\d{2}-\d{2}$/.test(iso) ? longDate(iso) : 'Pick a date';
</script>

<BoardBar
	label="{jobWord} training"
	value={trainedNow}
	max={onBoard.length}
	unit="trained"
	zero="Nobody yet, {plural(cards.length, 'person', 'people')}"
	children={tools}
/>
<StageBoard
	{tour}
	label="{jobWord} training"
	stages={TRAINING_STAGES}
	{cards}
	{canMove}
	{confirm}
	onshown={(all: Card[]) => (shown = all)}
	cardLabel={(c: Card) => c.name}
	cardmenu={(c: Card) =>
		c.rota
			? [
					[
						{
							label: 'Open',
							icon: 'arrow-right',
							href: `/admin/people/${encodeURIComponent(c.rota)}`
						},
						...linkGroup(`/admin/people/${encodeURIComponent(c.rota)}`)
					]
				]
			: []}
	onmove={(c: Card, to: string) => postMove(action, { name: c.name, job, to, sunday })}
>
	{#snippet card(c: Card)}
		<TrainingCard
			name={c.name}
			rota={c.rota}
			job={jobWord}
			tone={TRAINING_INFO[job].tone as 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video'}
			on={c.on}
		/>
	{/snippet}
</StageBoard>

{#if ask && toStage}
	<!-- The effect, not the mechanism: what the person becomes and that it only goes up. The
	     Sunday is a row; the date field under it is the way to change it. -->
	<ConfirmSheet
		bind:open={askOpen}
		title="Mark {firstName(ask.card.name)} as {toWord}?"
		body={boardMoveEffect({ person: ask.card.name, job: jobWord, to: toStage })}
		rows={[{ label: 'Sunday', value: sundayWords(sunday) }]}
		confirmLabel={boardConfirmLabel(toStage)}
		cancelLabel="Not now"
		onconfirm={() => answer(true)}
		oncancel={() => answer(false)}
	>
		<Field id="board-sunday" label="The Sunday it happened" type="date" bind:value={sunday} />
	</ConfirmSheet>
{/if}
