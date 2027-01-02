<script lang="ts">
	// Everybody who signed up, as one list (docs/DESIGN.md "Sign-ups list"): whoever waits for an
	// answer first, the longest wait on top, each with "Reply" and "Add to the team"; then whoever has
	// an answer; whoever joined or is not going ahead is folded. Nothing here emails anybody: Reply
	// opens the leader's own mail, and a move only says where somebody has got to, at once, with Undo.
	import { tick } from 'svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { Button, Card, EmptyState, ViewMenu } from '../ui/index.js';
	import EnquiryPanel from './EnquiryPanel.svelte';
	import SignupRow from './SignupRow.svelte';
	import { isPastorOnly } from '#lib/capabilities.js';
	import { expand } from '#lib/motion.js';
	import { quickSave } from '#lib/forms/quick-save.js';
	import { plural } from '#lib/format.js';
	import {
		MOVES,
		SIGNUP_TEAMS,
		SIGNUP_TEAM_WORDS,
		addHref,
		elsewhereWords,
		firstWord,
		replyLink,
		replyWords,
		type SignupTeam,
		type SignupWay
	} from '#lib/signups.js';
	import { mayWrite, writeWords } from '#lib/who-can.js';
	import { writeSheet, writeToLeads } from '#lib/write-leads.svelte.js';
	import type { EnquiryStage } from '#lib/server/enquiries.js';
	import type { SignupRows } from '#lib/server/enquiries-route.js';

	let {
		signups,
		teams,
		others = [],
		firstSunday = null
	}: {
		signups: SignupRows;
		/** Whose sign-ups this person reads. With more than one, a menu narrows the list to one. */
		teams: readonly SignupTeam[];
		/** Waiting on a team this person does not read: how many, never who. */
		others?: readonly { team: SignupTeam; waiting: number }[];
		firstSunday?: { days: string[]; onRota: string[] } | null;
	} = $props();
	type Row = SignupRows[number];

	const roles = $derived(page.data.myRoles ?? []);
	// A pastor reads along: the hub refuses their writes, so none is offered (hooks.server.ts).
	const reads = $derived(isPastorOnly(roles));
	const who = $derived(page.data.whoLeads);
	const me = $derived(String(page.data.rota || page.data.user?.name || '').split(' ')[0]);

	// One team, picked in the menu or by an old link or a leaders' email (`?team=`, `?view=band`).
	const param = $derived(page.url.searchParams);
	const asked = $derived(param.get('view') === 'band' ? 'worship' : param.get('team'));
	const team = $derived(SIGNUP_TEAMS.find((t) => t === asked && teams.includes(t)) ?? null);
	const go = (drop: string[], set: Record<string, string> = {}) => {
		const url = new URL(page.url.href);
		for (const k of drop) url.searchParams.delete(k);
		for (const [k, v] of Object.entries(set)) url.searchParams.set(k, v);
		void goto(url.pathname + url.search, { reset: false, replaceState: true });
	};
	const pick = (v: string) => go(['team', 'view'], v ? { team: v } : {});

	// A move and its Undo show at once. They hold until the page has read itself again, and no longer:
	// a `$derived` that is written to keeps that value until `signups` is new.
	let moved = $derived.by((): Record<string, Partial<Row>> => {
		void signups;
		return {};
	});
	const all = $derived(signups.map((s): Row => ({ ...s, ...moved[s.id] })));
	const rows = $derived(all.filter((s) => !team || s.teams.includes(team)));
	const last = (s: Row) => s.movedAt ?? s.when;
	const waiting = $derived(
		rows.filter((s) => s.stage === 'new').sort((a, b) => a.when.localeCompare(b.when))
	);
	const answered = $derived(
		rows
			.filter((s) => s.stage === 'contacted' || s.stage === 'tried')
			.sort((a, b) => last(b).localeCompare(last(a)))
	);
	const done = $derived(
		rows
			.filter((s) => s.stage === 'joined' || s.stage === 'closed')
			.sort((a, b) => last(b).localeCompare(last(a)))
	);
	let showDone = $state(false);
	// Whoever "Reply" was pressed for, until the leader says whether it went.
	let asking = $state<string | null>(null);

	async function move(s: Row, to: EnquiryStage) {
		if (to === s.stage) return;
		if (asking === s.id) asking = null;
		const { stage, mine, movedBy, movedAt } = s;
		const put = (now: Partial<Row>) => (moved = { ...moved, [s.id]: now });
		const back = () => put({ stage, mine, movedBy, movedAt });
		put({ stage: to, mine: true, movedAt: new Date().toISOString() });
		void follow(s.id);
		const saved = await quickSave({
			action: '?/move',
			fields: { id: s.id, stage: to },
			said: MOVES.find((m) => m.to === to)?.said(firstWord(s.name)),
			undo: { id: s.id, stage },
			after: (undone) => undone && back()
		});
		if (!saved) back();
	}

	/** The button that was pressed left with its row, so the keyboard goes on from the person's name. */
	async function follow(id: string) {
		await tick();
		if (document.activeElement && document.activeElement !== document.body) return;
		const at = document.getElementById(`signup-${id}`) ?? document.getElementById('signups-past');
		at?.focus({ preventScroll: true });
	}

	// The panel: opened by a name, or by a link to one person (`?open=`, home's "Needs you").
	let openId = $state<string | null>(null);
	const linked = $derived(param.get('open'));
	const open = $derived(all.find((s) => s.id === (openId ?? linked)) ?? null);
	// Kept while the panel slides away, so it never empties in front of somebody.
	let kept = $state.raw<Row | null>(null);
	$effect.pre(() => {
		if (open) kept = open;
	});
	function close() {
		openId = null;
		if (linked) go(['open']);
	}

	const named = (t: SignupTeam) =>
		who && !who.names[t]?.length ? `${SIGNUP_TEAM_WORDS[t]} (no leader yet)` : SIGNUP_TEAM_WORDS[t];
	function way(s: Row): SignupWay {
		const about = { ...s, ...s.asked };
		const from = { name: me, team: s.teams.find((t) => !team || t === team) ?? 'av' };
		return {
			reply: reads ? null : replyLink(about, from),
			note: replyWords(about, from),
			add: addHref(s, roles),
			// With more than one team in the list, each row says whose it is.
			whose: teams.length > 1 && !team ? s.teams.map(named).join(', ') : ''
		};
	}
	const noneFor = $derived(
		(team ? [team] : teams)
			.map((t) => (t === 'worship' ? 'the band or the choir' : SIGNUP_TEAM_WORDS[t]))
			.join(' or ')
	);
	const away = $derived(team ? [] : others.filter((o) => o.waiting > 0));
	const ready = () => void writeSheet().catch(() => {});
</script>

{#snippet list(items: Row[], first = false)}
	<ul class="rows">
		{#each items as s, i (s.id)}
			<SignupRow
				{s}
				way={way(s)}
				asking={asking === s.id}
				lead={first && i === 0}
				onopen={() => (openId = s.id)}
				onreply={() => (asking = s.id)}
				onnot={() => (asking = null)}
				onmove={reads ? undefined : (to) => void move(s, to)}
			/>
		{/each}
	</ul>
{/snippet}

{#if teams.length > 1}
	<div class="bar">
		<ViewMenu
			label="Team"
			options={[
				{ value: '', label: 'Every team' },
				...teams.map((t) => ({ value: t, label: SIGNUP_TEAM_WORDS[t] }))
			]}
			value={team ?? ''}
			onpick={pick}
		/>
	</div>
{/if}

<div class="lists">
	<Card
		title="Waiting for an answer"
		figure={waiting.length || undefined}
		pad="flush"
		tour="enquiry-board"
	>
		<div>
			{#if waiting.length}
				{@render list(waiting, true)}
			{:else}
				<div class="none">
					<EmptyState
						compact
						kind="done"
						icon={rows.length ? 'check' : 'mail'}
						title={rows.length ? 'Nobody is waiting' : `None for ${noneFor}`}
					>
						{rows.length
							? 'Everybody who signed up has an answer.'
							: 'Whoever fills in the form on the website shows up here right away.'}
					</EmptyState>
				</div>
			{/if}
			{#each away as o (o.team)}
				<!-- Somebody is waiting, only not for this leader: how many, and who has them. -->
				<div class="away">
					<p>{elsewhereWords([o], who)}</p>
					{#if mayWrite(o.team, 'signUps', who)}
						<Button
							type="button"
							variant="secondary"
							size="sm"
							icon="chat"
							onpointerenter={ready}
							onfocus={ready}
							onclick={(e) =>
								writeToLeads({
									can: 'signUps',
									team: o.team,
									about: `${plural(o.waiting, 'sign-up')} waiting for an answer`,
									from: e.currentTarget as HTMLElement
								})}
						>
							{writeWords(o.team, 'signUps', who)}
						</Button>
					{/if}
				</div>
			{/each}
		</div>
	</Card>

	{#if answered.length}
		<Card title="Answered" figure={answered.length} pad="flush">
			{@render list(answered)}
		</Card>
	{/if}

	{#if done.length}
		<div class="done">
			<Button
				type="button"
				id="signups-past"
				variant="quiet"
				icon="history"
				aria-expanded={showDone}
				aria-controls="signups-done"
				onclick={() => (showDone = !showDone)}
			>
				{showDone ? 'Hide' : 'Show'} past sign-ups ({done.length})
			</Button>
			{#if showDone}
				<div id="signups-done" transition:expand>
					<Card title="Joined or not going ahead" figure={done.length} pad="flush">
						{@render list(done)}
					</Card>
				</div>
			{/if}
		</div>
	{/if}
</div>

{#if kept}
	{@const s = kept}
	<EnquiryPanel
		bind:open={() => !!open, (v) => !v && close()}
		{s}
		way={way(s)}
		asking={asking === s.id}
		{firstSunday}
		onreply={() => (asking = s.id)}
		onnot={() => (asking = null)}
		onmove={reads ? undefined : (to) => void move(s, to)}
	/>
{/if}

<style>
	.bar {
		display: flex;
		margin-bottom: var(--s-3);
	}
	.lists {
		display: grid;
		gap: var(--s-4);
	}
	.rows {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	@media (min-width: 1024px) {
		.rows {
			display: grid;
			grid-template-columns: minmax(0, 5fr) minmax(0, 6fr) auto auto;
		}
	}
	.none {
		padding: var(--s-4);
	}
	.away {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-4);
		padding: var(--s-3) var(--s-4);
		border-top: 1px solid var(--ln);
	}
	.away p {
		margin: 0;
	}
	.done {
		display: grid;
		gap: var(--s-2);
		justify-items: start;
	}
	#signups-done {
		width: 100%;
	}
</style>
