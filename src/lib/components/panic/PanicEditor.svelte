<script lang="ts">
	// The structured editor for one help card, with what the operator will see beside it.
	// Five step boxes at most, each one short line with an optional guide; the order changes
	// with the up and down buttons. Saving puts the card live and marks it checked.
	import { enhance } from '$app/forms';
	import ChoiceChip from '#lib/components/ChoiceChip.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import { Button, Card, Field, IconButton } from '#lib/components/ui/index.js';
	import { GEAR_JOB_WORDS, GEAR_JOBS, type GearItem, type GearJob } from '#lib/gear.js';
	import {
		PANIC_LIMITS,
		type PanicCardView,
		type PanicContent,
		type PanicProblems,
		type PanicTry
	} from '#lib/panic.js';
	import { prefersReducedMotion } from '#lib/motion.js';
	import { slide } from 'svelte/transition';
	import PanicCard from './PanicCard.svelte';

	let {
		card,
		draft,
		expected,
		guides,
		gear,
		documents = [],
		problems = {},
		message = null,
		bad = false
	}: {
		/** What is stored now (empty for a new card). */
		card: PanicContent;
		/** Nobody has saved it yet. */
		draft: boolean;
		/** The updatedAt this page opened with. */
		expected: string;
		guides: { slug: string; title: string }[];
		gear: GearItem[];
		/** Library documents the whole team may open. */
		documents?: { id: string; title: string; old: boolean }[];
		problems?: PanicProblems;
		message?: string | null;
		bad?: boolean;
	} = $props();

	// The page is keyed on the card, so the first value is the one to edit.
	// svelte-ignore state_referenced_locally
	let title = $state(card.title);
	// svelte-ignore state_referenced_locally
	let job = $state<string>(card.job);
	// svelte-ignore state_referenced_locally
	let tries = $state<PanicTry[]>(
		card.tries.length ? card.tries.map((t) => ({ ...t })) : [{ text: '', guide: '' }]
	);
	// svelte-ignore state_referenced_locally
	let grab = $state(card.grab);
	// svelte-ignore state_referenced_locally
	let linked = $state<string[]>([...card.gear]);
	// svelte-ignore state_referenced_locally
	let fallback = $state(card.fallback);
	// svelte-ignore state_referenced_locally
	let docs = $state<string[]>([...(card.docs ?? [])]);
	const toggleDoc = (id: string) =>
		(docs = docs.includes(id) ? docs.filter((d) => d !== id) : [...docs, id]);
	let busy = $state(false);

	const guideOptions = $derived([
		{ value: '', label: 'No guide' },
		...guides.map((g) => ({ value: g.slug, label: g.title }))
	]);

	const preview = $derived<PanicCardView>({
		slug: 'preview',
		title: title || 'What is wrong?',
		job: job as GearJob | '',
		draft,
		tries: tries
			.filter((t) => t.text.trim())
			.map((t) => {
				const g = guides.find((x) => x.slug === t.guide);
				return { text: t.text, guide: g ? { slug: g.slug, title: g.title } : null };
			}),
		grab: grab || 'Who to grab',
		gear: gear.filter((g) => linked.includes(g.id)),
		fallback: fallback || 'The safe thing to do',
		docs: documents.filter((d) => docs.includes(d.id))
	});

	function move(i: number, by: number) {
		const next = [...tries];
		const [row] = next.splice(i, 1);
		next.splice(i + by, 0, row);
		tries = next;
	}

	const toggle = (id: string) =>
		(linked = linked.includes(id) ? linked.filter((g) => g !== id) : [...linked, id]);
</script>

{#if message}<Notice {bad}>{message}</Notice>{/if}
{#if draft}
	<p class="draft">
		This is a draft that came with the hub. Check every line against how your equipment really
		works, then save it.
	</p>
{/if}

<div class="dash">
	<Card tour="panic-card" class="s-7 m-12" title="The card">
		<form
			method="post"
			action="?/save"
			novalidate
			use:enhance={() => {
				busy = true;
				return async ({ update }) => {
					await update({ reset: false });
					busy = false;
				};
			}}
		>
			<input type="hidden" name="expected" value={expected} />
			<div class="two">
				<Field
					label="What is wrong?"
					id="pc-title"
					name="title"
					maxlength={PANIC_LIMITS.title}
					placeholder="As the operator would say it: Camera is black"
					error={problems.title}
					bind:value={title}
				/>
				<Field
					label="Which job?"
					id="pc-job"
					name="job"
					type="select"
					options={[
						{ value: '', label: 'Any job' },
						...GEAR_JOBS.map((j) => ({ value: j, label: GEAR_JOB_WORDS[j] }))
					]}
					error={problems.job}
					bind:value={job}
				/>
			</div>

			<fieldset class="steps">
				<legend>Things to try, in order</legend>
				<p class="adm-meta lead">
					One short line each, {PANIC_LIMITS.tries} at most. A step can open a guide.
				</p>
				{#if problems.tries}<p class="err" role="alert">{problems.tries}</p>{/if}
				<ol>
					{#each tries as t, i (t)}
						<li transition:slide={{ duration: prefersReducedMotion() ? 0 : 160 }}>
							<span class="n" aria-hidden="true">{i + 1}</span>
							<div class="line">
								<Field
									label="Step {i + 1}"
									hideLabel
									id="pc-step-{i}"
									name="step"
									maxlength={PANIC_LIMITS.step}
									placeholder={i === 0 ? 'The first thing to try' : 'The next thing to try'}
									bind:value={t.text}
								/>
							</div>
							<span class="moves">
								<IconButton
									icon="arrow-up"
									label="Move step {i + 1} up"
									disabled={i === 0}
									onclick={() => move(i, -1)}
								/>
								<IconButton
									icon="arrow-down"
									label="Move step {i + 1} down"
									disabled={i === tries.length - 1}
									onclick={() => move(i, 1)}
								/>
								<IconButton
									icon="close"
									label="Remove step {i + 1}"
									disabled={tries.length === 1}
									onclick={() => (tries = tries.filter((_, at) => at !== i))}
								/>
							</span>
							<div class="guide">
								<label class="guide-l" for="pc-guide-{i}">Guide to open</label>
								<Field
									label="Guide for step {i + 1}"
									hideLabel
									id="pc-guide-{i}"
									name="guide"
									type="select"
									options={guideOptions}
									bind:value={t.guide}
								/>
							</div>
						</li>
					{/each}
				</ol>
				{#if tries.length < PANIC_LIMITS.tries}
					<Button
						type="button"
						variant="secondary"
						icon="plus"
						onclick={() => (tries = [...tries, { text: '', guide: '' }])}
					>
						Add a step
					</Button>
				{/if}
			</fieldset>

			<Field
				label="Who to grab"
				id="pc-grab"
				name="grab"
				maxlength={PANIC_LIMITS.grab}
				hint="A role, never a name: the leader on duty, the sound operator."
				error={problems.grab}
				bind:value={grab}
			/>
			<Field
				label="If all else fails"
				id="pc-fallback"
				name="fallback"
				type="textarea"
				rows={2}
				maxlength={PANIC_LIMITS.fallback}
				hint="The safe way to carry on."
				error={problems.fallback}
				bind:value={fallback}
			/>

			{#if gear.length}
				<details open={!!problems.gear || undefined}>
					<summary>Gear this card is about ({linked.length} linked)</summary>
					<fieldset class="gear">
						<legend class="visually-hidden">Gear this card is about</legend>
						{#if problems.gear}<p class="err" role="alert">{problems.gear}</p>{/if}
						{#each gear as g (g.id)}
							<ChoiceChip
								type="checkbox"
								name="gear"
								value={g.id}
								label={g.name}
								hint={g.room || undefined}
								checked={linked.includes(g.id)}
								onchange={() => toggle(g.id)}
							/>
						{/each}
					</fieldset>
				</details>
			{/if}

			{#if documents.length}
				<details open={!!problems.docs || undefined}>
					<summary>Documents this card links ({docs.length} linked)</summary>
					<fieldset class="gear">
						<legend class="visually-hidden">Documents this card links</legend>
						{#if problems.docs}<p class="err" role="alert">{problems.docs}</p>{/if}
						{#each documents as d (d.id)}
							<ChoiceChip
								type="checkbox"
								name="docs"
								value={d.id}
								label={d.title}
								hint={d.old ? 'Not current' : undefined}
								checked={docs.includes(d.id)}
								onchange={() => toggleDoc(d.id)}
							/>
						{/each}
					</fieldset>
				</details>
			{/if}

			<p class="never">No names, passwords or network details on a card.</p>
			<div class="acts">
				<Button type="submit" size="lg" {busy}>{draft ? 'Save as checked' : 'Save card'}</Button>
				<Button href="/my/help?view=manage" size="lg" variant="quiet">Back to the cards</Button>
			</div>
		</form>
	</Card>

	<Card class="s-5 m-12 pc-preview" title="What the operator sees">
		<PanicCard card={preview} level={3} />
	</Card>
</div>

<style>
	.draft,
	.never {
		margin: 0;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--warnbg);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.dash {
		align-items: start;
	}
	form {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		min-width: 0;
	}
	/* What is wrong gets the width; the job is a short pick beside it. Both start on one line. */
	.two {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
		gap: var(--s-3);
		align-items: start;
	}
	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		padding: 0;
		font-weight: var(--w-semi);
	}
	.lead {
		margin: var(--s-1) 0 var(--s-3);
	}
	ol {
		display: grid;
		gap: var(--s-2);
		margin: 0 0 var(--s-3);
		padding: 0;
		list-style: none;
	}
	/* One step: its number, its line and the order buttons on a row; the guide tucked under
	   the line, so five steps read as five rows, not ten boxes. */
	ol li {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr) max-content;
		gap: var(--s-1) var(--s-3);
		align-items: start;
		padding: var(--s-3);
		border: var(--ring-w-1) solid var(--ln);
		border-radius: var(--r-lg);
	}
	.n {
		display: grid;
		place-items: center;
		inline-size: var(--s-8);
		block-size: var(--input-h);
		color: var(--ink2);
		font-weight: var(--w-bold);
	}
	.line {
		min-width: 0;
	}
	.guide {
		grid-column: 2;
		display: grid;
		grid-template-columns: max-content minmax(0, 20rem);
		gap: var(--s-3);
		align-items: center;
		min-width: 0;
	}
	.guide-l {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.moves {
		display: inline-flex;
		min-height: var(--input-h);
		align-items: center;
	}
	@media (min-width: 1024px) {
		/* The operator's view stays beside the form while it scrolls. */
		.dash :global(.pc-preview) {
			position: sticky;
			top: calc(var(--sticky-top) + var(--s-4));
		}
	}
	@media (max-width: 639.98px) {
		.two {
			grid-template-columns: minmax(0, 1fr);
		}
		ol li {
			grid-template-columns: max-content minmax(0, 1fr);
		}
		.line {
			grid-column: 2;
		}
		.guide {
			grid-column: 1 / -1;
			grid-row: 2;
			grid-template-columns: minmax(0, 1fr);
			gap: var(--s-1);
		}
		.moves {
			grid-column: 1 / -1;
			grid-row: 3;
			justify-content: flex-end;
			min-height: 0;
		}
	}
	summary {
		min-height: var(--btn-h);
		align-content: center;
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.gear {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.err {
		width: 100%;
		margin: 0 0 var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--bad);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
</style>
