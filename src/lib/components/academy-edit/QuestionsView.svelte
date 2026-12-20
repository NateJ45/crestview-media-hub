<script lang="ts">
	// Questions to check, one kind of Academy editing: the course questions no person has checked
	// yet, with their right answers laid out, and a button to mark each one (or a whole course)
	// checked. The detail streams in (it is read on this view only); the shared CourseReview draws it.
	import type { Snippet } from 'svelte';
	import { Skeleton, Toolbar } from '#lib/components/ui/index.js';
	import CourseReview from '#lib/components/courses/CourseReview.svelte';
	import type { QuestionsData } from '#lib/server/academy-editing-read.js';

	let {
		detail,
		form,
		lead
	}: {
		detail: Promise<QuestionsData>;
		form: { ok?: boolean; message?: string } | null;
		/** The page's kind menu. */
		lead: Snippet;
	} = $props();
</script>

<Toolbar label="Academy editing">
	{#snippet start()}{@render lead()}{/snippet}
</Toolbar>

{#await detail}
	<Skeleton />
{:then data}
	<CourseReview {data} {form} checkAction="?/checkQuestions" changeAction="?/changeQuestion" />
{/await}
