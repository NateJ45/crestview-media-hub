<script lang="ts">
	// "Add a lesson" (docs/DESIGN.md "Course editor"): one box for what the lesson is about. "Write
	// this lesson" keeps the course as it stands, makes the lesson's page and opens it for the words.
	// The same words narrow the guides the team already has, so nobody writes one twice: "Use" makes
	// a guide the lesson instead. Somebody who may not write guides only gets the list.
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import HiddenFields from '#lib/components/admin/HiddenFields.svelte';
	import { Button, Field, QuickRow, QuickRows, Sheet, WhoCan } from '#lib/components/ui/index.js';
	import { guidesLike, type LessonGuide } from '#lib/course-lessons.js';
	import { WIKI_LIMITS, areaLabel } from '#lib/wiki/types.js';

	let {
		open = $bindable(false),
		summary = $bindable(''),
		course,
		guides,
		mayWrite,
		problem = '',
		onuse,
		onwritten
	}: {
		open?: boolean;
		/** The course in one line: asked for here while it has none, as nothing can be kept without it. */
		summary?: string;
		/** The course as it stands on screen: what its own form would send. */
		course: { title: string; meta: string; updatedAt: string };
		/** The guides that are not in the course yet. */
		guides: LessonGuide[];
		mayWrite: boolean;
		/** Why the lesson could not be started, from the server. */
		problem?: string;
		/** A guide was picked as the lesson. */
		onuse: (g: LessonGuide) => void;
		/** The lesson is made and its page is about to open: the course is kept, so nothing is lost. */
		onwritten: () => void;
	} = $props();

	let words = $state('');
	let missing = $state('');
	let busy = $state(false);
	/** Asked once the sheet opens, and not taken away while somebody is typing it. */
	let askSummary = $state(false);
	$effect(() => {
		if (open) askSummary = untrack(() => !summary.trim());
		else {
			words = '';
			missing = '';
		}
	});
	const found = $derived(guidesLike(guides, words));
	const typed = $derived(!!words.trim());

	const write: SubmitFunction = ({ cancel }) => {
		missing = typed ? '' : 'Say what the lesson is about first.';
		if (missing) {
			cancel();
			document.getElementById('lesson-about')?.focus();
			return;
		}
		busy = true;
		return async ({ result, update }) => {
			if (result.type === 'redirect') onwritten();
			await update({ reset: false });
			busy = false;
		};
	};
	function use(g: LessonGuide) {
		onuse(g);
		open = false;
	}
</script>

<Sheet bind:open title="Add a lesson">
	<div class="stack">
		{#if mayWrite}
			<form id="lesson-add" class="stack" method="POST" action="?/writeLesson" use:enhance={write}>
				<HiddenFields values={course} />
				<Field
					id="lesson-about"
					name="lesson"
					label="What is the lesson about?"
					hint="A few words, like: Turn the sound desk on"
					bind:value={words}
					maxlength={WIKI_LIMITS.title}
					autocomplete="off"
					data-autofocus
					error={(typed ? '' : missing) || problem}
				/>
				{#if askSummary}
					<Field
						id="lesson-summary"
						label="And the whole course in one line"
						hint="Shown under its title in the library."
						bind:value={summary}
						maxlength={300}
						autocomplete="off"
					/>
				{/if}
			</form>
		{:else}
			<Field
				id="lesson-about"
				type="search"
				icon="search"
				label="Find a guide"
				bind:value={words}
				autocomplete="off"
				data-autofocus
			/>
			<WhoCan can="lesson" about={course.title} />
		{/if}
		{#if found.length}
			<QuickRows
				title={mayWrite ? 'Or use a guide you have' : 'Guides you can use'}
				aside={typed ? `${found.length} like that` : undefined}
			>
				{#each found as g (g.id)}
					<QuickRow label={g.title}>
						{#snippet sub()}{areaLabel(g.area)}{/snippet}
						<Button type="button" size="sm" variant="secondary" icon="plus" onclick={() => use(g)}>
							Use<span class="visually-hidden"> {g.title}</span>
						</Button>
					</QuickRow>
				{/each}
			</QuickRows>
		{:else}
			<p class="adm-muted" role="status">
				{mayWrite
					? 'No guide is about that yet, so this one is new.'
					: 'No guide is about that yet.'}
			</p>
		{/if}
	</div>
	{#snippet footer()}
		{#if mayWrite}
			<Button type="submit" form="lesson-add" {busy} busyLabel="Opening">Write this lesson</Button>
		{/if}
		<Button type="button" variant="secondary" onclick={() => (open = false)}>
			{mayWrite ? 'Cancel' : 'Close'}
		</Button>
	{/snippet}
</Sheet>
