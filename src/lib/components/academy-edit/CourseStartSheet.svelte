<script lang="ts">
	// "Start a course": its title and what it is for in one line; the address folds away, as it comes
	// from the title. It posts to the page's `?/startCourse`, which starts a draft and opens its
	// editor. A refusal comes back in the title field and keeps the sheet open (the page reopens it).
	import { enhance } from '$app/forms';
	import { Button, Field, Sheet } from '#lib/components/ui/index.js';

	let {
		open = $bindable(false),
		error = null
	}: {
		open?: boolean;
		/** The refusal in words, from the action. */
		error?: string | null;
	} = $props();

	let title = $state('');
	let summary = $state('');
	let slug = $state('');
	let starting = $state(false);
</script>

<Sheet bind:open title="Start a course">
	<form
		id="course-start"
		method="POST"
		action="?/startCourse"
		use:enhance={() => {
			starting = true;
			return async ({ update }) => {
				await update({ reset: false });
				starting = false;
			};
		}}
	>
		<div class="stack">
			<Field
				label="Course title"
				id="course-title"
				data-autofocus
				name="title"
				bind:value={title}
				hint="A few words, like: Running the livestream"
				{error}
			/>
			<Field
				label="In one line, what will people learn?"
				id="course-summary"
				name="summary"
				bind:value={summary}
				maxlength={300}
				hint="Shown under the title in the library. You can change it later."
			/>
			<details>
				<summary>Choose the address yourself</summary>
				<Field
					label="Address"
					optional
					id="course-slug"
					name="slug"
					bind:value={slug}
					hint="Small letters and dashes. Left empty, it comes from the title. It cannot change later."
				/>
			</details>
		</div>
	</form>
	{#snippet footer()}
		<Button type="submit" form="course-start" disabled={starting}>
			{starting ? 'Starting...' : 'Start the course'}
		</Button>
		<Button type="button" variant="secondary" onclick={() => (open = false)}>Cancel</Button>
	{/snippet}
</Sheet>

<style>
	summary {
		width: fit-content;
		padding: var(--s-2) 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	details[open] summary {
		margin-bottom: var(--s-2);
	}
</style>
