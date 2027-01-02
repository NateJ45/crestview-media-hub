<script lang="ts">
	// One sign-up in full, beside the list (docs/DESIGN.md "Sign-ups list"): the only place their
	// address or number is shown, all of what they asked, and what is left to do once they are on a team.
	import { Button, DetailPanel, Menu, WhoCan } from '../ui/index.js';
	import BringIn from './BringIn.svelte';
	import EnquiryTodo from './EnquiryTodo.svelte';
	import SignupFacts from './SignupFacts.svelte';
	import SignupSent from './SignupSent.svelte';
	import { MOVES, firstWord, stageWords, type SignupWay } from '#lib/signups.js';
	import type { EnquiryStage } from '#lib/server/enquiries.js';
	import type { SignupRows } from '#lib/server/enquiries-route.js';
	import { fmtStamp } from '#lib/admin-format.js';

	let {
		open = $bindable(false),
		s,
		way,
		asking = false,
		firstSunday = null,
		onreply,
		onnot,
		onmove
	}: {
		open?: boolean;
		s: SignupRows[number];
		way: SignupWay;
		/** Reply was pressed, so the panel asks whether it went, as the row does. */
		asking?: boolean;
		/** The days and buddies to pick from; null when this leader may not plan a first Sunday. */
		firstSunday?: { days: string[]; onRota: string[] } | null;
		onreply: () => void;
		onnot: () => void;
		/** Left out for whoever only reads (a pastor): the panel then names who answers. */
		onmove?: (to: EnquiryStage) => void;
	} = $props();

	const first = $derived(firstWord(s.name));
	const waiting = $derived(s.stage === 'new');
	const going = $derived(s.stage !== 'joined' && s.stage !== 'closed');
	const todo = $derived(
		s.todo?.rota || s.stage === 'tried' || s.stage === 'joined' ? s.todo : null
	);
</script>

{#snippet foot()}
	<Menu
		label="Change where they are"
		align="start"
		items={MOVES.map((m) => ({
			label: m.label,
			selected: m.to === s.stage,
			onselect: () => m.to !== s.stage && onmove?.(m.to)
		}))}
	/>
	{#if waiting && way.reply}
		<Button
			href={way.reply.href}
			icon={way.reply.by === 'email' ? 'mail' : 'chat'}
			variant={asking ? 'secondary' : 'primary'}
			onclick={onreply}
		>
			{way.reply.by === 'email' ? 'Reply' : 'Text'}
		</Button>
	{:else if going && way.add && !s.todo?.rota}
		<Button href={way.add} icon="plus">Add to the team</Button>
	{/if}
{/snippet}

<DetailPanel bind:open title={s.name} footer={onmove ? foot : undefined}>
	{#if asking && waiting && way.reply}
		<div class="block">
			<SignupSent
				{first}
				by={way.reply.by}
				contact={s.contact}
				note={way.note}
				onsent={() => onmove?.('contacted')}
				{onnot}
			/>
		</div>
	{/if}
	<div class="block">
		<SignupFacts
			contact={s.contact}
			job={s.job}
			question={s.question}
			more={[
				['Signed up', fmtStamp(s.when)],
				[
					'Where they are',
					stageWords(s.stage) + (s.movedAt && !waiting ? `, ${fmtStamp(s.movedAt)}` : '')
				],
				...(s.emailed === 'failed'
					? ([['Email to the leaders', 'Did not go, so nobody was told by email.']] as const)
					: [])
			]}
		/>
	</div>
	{#if s.bring && s.stage !== 'closed'}<BringIn id={s.id} name={s.name} {...s.bring} />{/if}
	{#if todo}
		<div class="block">
			<EnquiryTodo
				{todo}
				links
				enquiryId={s.id}
				name={s.name}
				addHref={way.add}
				plan={s.plan}
				suggested={s.suggested}
				{firstSunday}
			/>
		</div>
	{/if}
	{#if going && !onmove}
		<WhoCan can="signUps" team={s.teams[0]} about={s.name} />
	{:else if going && !way.add && !s.bring}
		<WhoCan can="people" team={s.teams[0]} about="{s.name}, who signed up" />
	{/if}
</DetailPanel>

<style>
	.block {
		margin-bottom: var(--s-4);
	}
</style>
