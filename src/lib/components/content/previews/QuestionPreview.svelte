<script lang="ts">
	// A question's preview: the learner's real QuestionField, drawn from publicQuestion() so the
	// right answer and "Why" are stripped before the field ever sees them (the field is given only
	// a PublicQuestion). Inside PreviewShell, so it is inert: keys and taps cannot enter it. An
	// order question is drawn shuffled, as a learner gets it.
	import QuestionField from '#lib/components/courses/QuestionField.svelte';
	import { publicQuestion, type Given, type QuizQuestion } from '#lib/courses.js';
	import PreviewShell from './PreviewShell.svelte';

	let {
		question,
		label,
		id
	}: {
		/** The question as the editor holds it; only its public part is used. */
		question: Pick<QuizQuestion, 'id' | 'type' | 'prompt' | 'choices'>;
		/** The small line above the prompt ("Question 2"). */
		label: string;
		/** A unique id for this preview's frame. */
		id: string;
	} = $props();

	// One fixed seed: the same question always previews in the same shuffled order.
	const shown = $derived(
		publicQuestion(
			{ ...question, answer: undefined, why: '', checked: false } as QuizQuestion,
			'preview'
		)
	);
	let answers = $state<Record<string, Given | undefined>>({});
</script>

<PreviewShell {id}>
	<div class="qp">
		<QuestionField q={shown} bind:answers {label} />
	</div>
</PreviewShell>
{#if question.type === 'order'}
	<p class="qp-note">Shown shuffled to learners.</p>
{/if}

<style>
	.qp {
		padding: var(--s-4);
	}
	.qp-note {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
</style>
