<script lang="ts">
	// The end of a lesson is the page's one `ActionBar` (DESIGN.md "Phone kit", "Docked action
	// bar"): docked by the thumb below 1024px, a plain row at the end of the lesson from there.
	// Previous lesson at the left, then ONE lead: "Mark done, next lesson" (or on to the exam)
	// when there is no check; "Go to the check" while a check waits; "Next lesson" once the
	// lesson is done. After a passed check this is the only Next button on the page.
	// While a phone's lesson check is on screen its stepper buttons take the bar (`stepper`).
	// "Take the tick off" and "All lessons" stay quiet links after the text, never in the bar.
	// What to do rides in the form action's address, so no hidden fields.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { ActionBar, Button } from '#lib/components/ui/index.js';
	import type { Action } from '#lib/components/ui/action.js';
	import type { StepperBar } from '#lib/components/courses/QuestionStepper.svelte';
	import { nextLessonHref } from '#lib/learn-preload.js';

	const FORM = 'lesson-mark';

	let {
		base,
		done,
		next,
		prev,
		n,
		of,
		hasCheck = false,
		stepper = null
	}: {
		base: string;
		done: boolean;
		next: { id: string } | null;
		prev: { id: string; n: number } | null;
		/** This lesson's number and how many the course has: the bar's line. */
		n: number;
		of: number;
		/** The lesson has a check: passing it ticks the lesson, so there is no reading tick. */
		hasCheck?: boolean;
		/** A phone's lesson check is on screen: its buttons take the bar. */
		stepper?: StepperBar | null;
	} = $props();

	const go = $derived(next ? next.id : 'quiz');
	let busy = $state(false);

	const back = $derived<Action | undefined>(
		prev ? { label: 'Previous', href: `${base}/${prev.id}` } : undefined
	);
	const lead = $derived<Action>(
		done
			? {
					label: next ? 'Next lesson' : 'On to the final exam',
					// After a check the next page says "Lesson n done", as "Mark done" does.
					// The same address the lesson page fetches ahead (learn-preload.ts); the exam never is.
					href:
						nextLessonHref({ base, next, done, hasCheck, n }) ??
						(hasCheck ? `${base}/${go}?done=${n}` : `${base}/${go}`)
				}
			: hasCheck
				? { label: 'Go to the check', href: '#lesson-check' }
				: {
						label: next ? 'Mark done, next lesson' : 'Mark done, on to the exam',
						type: 'submit',
						form: FORM,
						busy,
						busyLabel: 'Saving'
					}
	);
	const note = $derived(done ? `Lesson ${n} of ${of} done` : `Lesson ${n} of ${of}`);
</script>

<div class="foot">
	{#if !hasCheck && !done}
		<form
			id={FORM}
			method="POST"
			action="?/mark&done=1&go={encodeURIComponent(go)}"
			use:busyEnhance={{ busy: (b) => (busy = b), reset: false }}
		></form>
	{/if}
	<ActionBar
		primary={stepper?.primary ?? lead}
		back={stepper ? stepper.back : back}
		note={stepper ? (stepper.note ?? note) : note}
		desktop="inline"
		label="This lesson"
	/>
	<div class="sub">
		{#if done && !hasCheck}
			<form method="POST" action="?/mark&done=0" use:busyEnhance={{ reset: false }}>
				<Button type="submit" variant="quiet">Take the tick off</Button>
			</form>
		{/if}
		<Button href={base} variant="quiet">All lessons</Button>
	</div>
</div>

<style>
	.foot {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		padding-top: var(--s-4);
		border-top: 1px solid var(--ln);
	}
	.sub {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
</style>
