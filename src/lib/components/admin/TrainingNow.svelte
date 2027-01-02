<script lang="ts">
	// The top of Team training (docs/DESIGN.md "Team training"), above the board: the question a
	// leader opens the page with, answered in its first line. Who is ready, longest wait first. With
	// a Sunday on the job behind them the row holds the one press that signs it off, for that Sunday,
	// through the same `signOff` the board and a person's page use, and Undo puts the training mark
	// back too. With no Sunday yet it says so and opens the person. Then everybody else on the way,
	// longest on the same step first. With nobody ready it says that, and who would show here.
	import { tick } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { Avatar, Button, Card, ListRow } from '#lib/components/ui/index.js';
	import { quickSave } from '#lib/forms/quick-save.js';
	import { signOffHref } from '#lib/signoff-pick.js';
	import { dayDate } from '#lib/team.js';
	import {
		learnerKey,
		onStepWords,
		readyWords,
		sundayWords,
		type LearnerNow
	} from '#lib/training-now.js';

	let {
		learners,
		today,
		canEdit = false
	}: {
		learners: LearnerNow[];
		today: string;
		/** `rota.edit`: the pastor reads the same list with no button. */
		canEdit?: boolean;
	} = $props();

	// Pressed a moment ago: off the list at once, the page's own data follows.
	let signed = $state<string[]>([]);
	const ready = $derived(learners.filter((l) => l.ready && !signed.includes(learnerKey(l))));
	const going = $derived(learners.filter((l) => !l.ready));
	// Rows before "Show all": enough to see who is stuck, never a wall of names, and fewer beside
	// "Waiting for you", so the two cards end near each other and the board is soon in view.
	const first = $derived(ready.length ? 3 : 5);
	let all = $state(false);
	const shown = $derived(all ? going : going.slice(0, first));

	// The row somebody pressed in goes, so the keyboard lands on the list it was in, never at the top
	// of the page, and never on the next "Sign off", where a second press would sign off somebody else.
	let list = $state<HTMLElement>();
	async function keepPlace() {
		if (!list?.contains(document.activeElement)) return;
		await tick();
		list.focus({ preventScroll: true });
	}

	async function sign(l: LearnerNow) {
		const key = learnerKey(l);
		const back = () => (signed = signed.filter((k) => k !== key));
		const fields = {
			person: l.person,
			job: l.job,
			step: l.step,
			sunday: l.been,
			was: l.level
		};
		signed = [...signed, key];
		void keepPlace();
		const ok = await quickSave({
			action: '?/signoff',
			fields,
			said: `Signed off for ${l.person}: ${l.title}, ${dayDate(l.been)}.`,
			undo: { ...fields, undo: '1' },
			after: (undone) => undone && back()
		});
		if (!ok) back();
	}
</script>

<!-- Side by side only when both have names in them: one line of words needs no half page. -->
<div class="now" class:pair={ready.length > 0 && going.length > 0} data-tour="training-now">
	<Card
		pad="flush"
		title="Waiting for you"
		figure={ready.length ? String(ready.length) : undefined}
	>
		<div class="list" tabindex="-1" bind:this={list}>
			{#if ready.length}
				<ul class="ui-list ready">
					{#each ready as l (learnerKey(l))}
						{#snippet face()}<Avatar name={l.person} size={40} />{/snippet}
						{#snippet when()}
							<span class="when">
								{[sundayWords(l), readyWords(l, today)].filter(Boolean).join('. ')}
							</span>
						{/snippet}
						{#snippet press()}
							<Button type="button" variant="secondary" icon="check" onclick={() => sign(l)}>
								Sign off<span class="visually-hidden">: {l.person}, {l.title}</span>
							</Button>
						{/snippet}
						<ListRow
							title={l.person}
							meta="{l.label}: {l.title}"
							metaLines={2}
							href={signOffHref(l.person, l.job)}
							leading={face}
							status={when}
							action={canEdit && l.been ? press : undefined}
						/>
					{/each}
				</ul>
			{:else}
				<p class="nobody">
					<Icon name="check" size={20} />
					<span>
						<strong>Nobody is waiting for you to sign off right now.</strong>
						Somebody shows here when their next step is one you sign off.
					</span>
				</p>
			{/if}
		</div>
	</Card>

	{#if going.length}
		<Card pad="flush" title="On the way" figure={String(going.length)}>
			<ul class="ui-list">
				{#each shown as l (learnerKey(l))}
					{#snippet face()}<Avatar name={l.person} size={32} />{/snippet}
					{#snippet stuck()}<span class="when">{onStepWords(l, today)}</span>{/snippet}
					<ListRow
						title={l.person}
						meta="{l.label}, step {l.at} of {l.total}: {l.title}"
						metaLines={2}
						href={signOffHref(l.person, l.job)}
						leading={face}
						status={onStepWords(l, today) ? stuck : undefined}
					/>
				{/each}
			</ul>
			{#if going.length > first}
				<div class="more">
					<Button type="button" variant="quiet" onclick={() => (all = !all)} aria-expanded={all}>
						{all ? 'Show fewer' : `Show all ${going.length}`}
					</Button>
				</div>
			{/if}
		</Card>
	{/if}
</div>

<style>
	.now {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--gutter);
		align-items: start;
	}
	@media (min-width: 1024px) {
		.pair {
			grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
		}
	}
	/* On a phone the button goes under the words, at their edge, so neither squeezes the other. */
	@media (max-width: 479.98px) {
		.ready :global(.has-action) {
			flex-wrap: wrap;
		}
		.ready :global(.has-action > .row) {
			flex-basis: 100%;
		}
		.ready :global(.has-action > .act) {
			padding: 0 var(--card-pad) var(--s-3) calc(var(--card-pad) + var(--s-10) + var(--s-3));
		}
	}
	.list:focus {
		outline: none;
	}
	.when {
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
	}
	.nobody {
		display: flex;
		gap: var(--s-3);
		margin: 0;
		padding: var(--card-pad);
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.nobody :global(svg) {
		flex: none;
		margin-top: var(--s-h);
		color: var(--ok);
	}
	.nobody strong {
		display: block;
		color: var(--ink);
	}
	.more {
		display: flex;
		justify-content: center;
		padding: var(--s-1) var(--s-3) var(--s-2);
		border-top: 1px solid var(--ln);
	}
</style>
