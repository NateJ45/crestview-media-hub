<script lang="ts">
	// What opens under a lesson's row in the course editor: where its words are read from, the
	// minutes, links to watch or read, and the check at the end. The words themselves are written on
	// the lesson's own page ("Edit the words" on the row).
	import { Button, Field, IconButton } from '#lib/components/ui/index.js';
	import { MAX_CHECK, MAX_LINKS } from '#lib/courses.js';
	import QuestionsEditor from './QuestionsEditor.svelte';
	import type { EditLesson } from './lesson-edit.js';
	import { blankQuestion } from './question-edit.js';

	let {
		lesson = $bindable(),
		n,
		guides,
		newId
	}: {
		lesson: EditLesson;
		/** Its place in the course, from 1. */
		n: number;
		/** The pages it could read from. */
		guides: { value: string; label: string }[];
		/** A question id nobody in the course is using. */
		newId: () => string;
	} = $props();
</script>

<div class="stack lesson">
	<div class="pair">
		<Field
			type="select"
			id={`guide-${lesson.id}`}
			label="The words come from"
			bind:value={lesson.guide}
			options={guides}
		/>
		<Field
			id={`min-${lesson.id}`}
			label="Minutes it takes"
			type="number"
			min="1"
			max="120"
			bind:value={lesson.minutes}
		/>
	</div>
	<section class="part" aria-label="Links for lesson {n}">
		<h3>Links to watch or read</h3>
		{#if lesson.links.length}
			<ul class="links">
				{#each lesson.links as k, i (i)}
					<li class="link">
						<Field id={`lbl-${lesson.id}-${i}`} label="Link {i + 1}: a few words" hideLabel>
							{#snippet children(a)}
								<input
									class="input"
									type="text"
									maxlength="120"
									placeholder="A few words"
									bind:value={k.label}
									{...a}
								/>
							{/snippet}
						</Field>
						<Field
							id={`href-${lesson.id}-${i}`}
							label="Link {i + 1}: address"
							hideLabel
							bind:value={k.href}
							placeholder="https://"
							inputmode="url"
						/>
						<IconButton
							icon="close"
							label="Remove link {i + 1} of lesson {n}"
							onclick={() => lesson.links.splice(i, 1)}
						/>
					</li>
				{/each}
			</ul>
		{/if}
		<div>
			<Button
				type="button"
				variant="quiet"
				icon="plus"
				disabled={lesson.links.length >= MAX_LINKS}
				onclick={() => lesson.links.push({ label: '', href: '' })}
			>
				Add a link<span class="visually-hidden"> to lesson {n}</span>
			</Button>
		</div>
	</section>
	<section class="part" aria-label="Check for lesson {n}">
		<h3>Check at the end</h3>
		{#if lesson.check}
			<p class="adm-meta">3 to 6 short questions; passing it ticks the lesson.</p>
			<QuestionsEditor
				bind:questions={lesson.check}
				max={MAX_CHECK}
				scope={lesson.id}
				{newId}
				subject="check question"
				addLabel="Add a check question"
			/>
			<div>
				<Button type="button" variant="quiet" onclick={() => (lesson.check = null)}>
					Remove the check<span class="visually-hidden"> from lesson {n}</span>
				</Button>
			</div>
		{:else}
			<p class="adm-meta">No check yet. Without one, reading the lesson ticks it.</p>
			<div>
				<Button
					type="button"
					variant="quiet"
					icon="plus"
					onclick={() => (lesson.check = [blankQuestion(newId())])}
				>
					Add a check<span class="visually-hidden"> to lesson {n}</span>
				</Button>
			</div>
		{/if}
	</section>
</div>

<style>
	.lesson {
		padding-top: var(--s-2);
	}
	/* The guide gets the width; minutes is a short number beside it. */
	.pair {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 10rem);
		gap: var(--s-3);
		align-items: start;
	}
	.part {
		display: grid;
		gap: var(--s-2);
		padding-top: var(--s-4);
		border-top: var(--ring-w-1) solid var(--ln);
	}
	h3 {
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	/* One grid for every link, so the words, the addresses and Remove each keep a column. */
	.links {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 3fr) max-content;
		gap: var(--s-2) var(--s-3);
		align-items: center;
	}
	.link {
		display: grid;
		grid-template-columns: subgrid;
		grid-column: 1 / -1;
		align-items: center;
	}
	@media (max-width: 639.98px) {
		.pair {
			grid-template-columns: minmax(0, 1fr);
		}
		.links {
			grid-template-columns: minmax(0, 1fr) max-content;
		}
		/* A link's words and address stack; Remove sits beside the pair. */
		.link > :global(:nth-child(2)) {
			grid-column: 1;
			grid-row: 2;
		}
		.link > :global(:nth-child(3)) {
			grid-column: 2;
			grid-row: 1 / span 2;
		}
	}
</style>
