<script lang="ts">
	// The /try page: the words, three numbered steps and a photo beside the form (the lead
	// element), then the join form link. Shows the form's last answer when it comes back.
	import { page } from '$app/state';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import type { LiveData, TryFormBlock } from '#lib/blocks/types.js';
	import JoinFormLink from '#lib/components/public/JoinFormLink.svelte';
	import TryForm from '#lib/components/public/TryForm.svelte';
	import { clipReveal, lineReveal } from '#lib/components/public/page-motion.js';
	import { photoSrc, photoSrcset } from '#lib/content/photos.js';

	type Choice = import('svelte').ComponentProps<typeof TryForm>['job'];

	let {
		block,
		form,
		job,
		shadowSunday = null
	}: {
		block: TryFormBlock;
		form?: LiveData['form'];
		job?: LiveData['job'];
		shadowSunday?: LiveData['shadowSunday'];
	} = $props();
	const photo = $derived(resolvePhoto(block.photo, page.data.libraryPhotos));
	const headId = $derived(`${block.id}-form-h`);
</script>

<div class="try">
	<div class="intro">
		<h1 use:lineReveal>{block.title}</h1>
		<p class="lede">{block.lede}</p>
		<ol class="next">
			{#each block.items as n, i (n.title)}
				<li>
					<span class="n" aria-hidden="true">{i + 1}</span>
					<span class="words"><strong>{n.title}</strong><span>{n.text}</span></span>
				</li>
			{/each}
		</ol>
		{#if photo}
			<img
				class="photo"
				use:clipReveal={{ parallax: false }}
				src={photoSrc(photo)}
				srcset={photoSrcset(photo)}
				sizes="(min-width: 1024px) 40vw, 100vw"
				alt={photo.alt}
				width={photo.width}
				height={photo.height}
				loading="lazy"
				decoding="async"
				style:object-position={photo.position}
			/>
		{/if}
	</div>

	<section class="card" aria-labelledby={headId}>
		<h2 id={headId}>{block.formTitle}</h2>
		<TryForm
			values={form?.values}
			errors={form?.errors}
			problem={form?.problem ?? null}
			job={job as Choice}
			sunday={shadowSunday}
			eagerCheck
		/>
	</section>
</div>
<JoinFormLink />

<style>
	.try {
		display: grid;
		gap: var(--s-6);
		align-items: start;
	}
	.intro {
		display: grid;
		gap: var(--s-5);
		min-width: 0;
	}
	h1 {
		font-family: var(--serif);
		font-weight: var(--w-semi);
		font-size: var(--pub-display-1);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		overflow-wrap: break-word;
	}
	.lede {
		max-width: 34rem;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.next {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-4);
		max-width: 34rem;
	}
	.next li {
		display: flex;
		gap: var(--s-3);
	}
	.n {
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		flex: none;
		border-radius: var(--r-pill);
		background: var(--acc);
		color: var(--sf);
		font-weight: var(--w-bold);
	}
	.words {
		display: grid;
		gap: var(--s-h);
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.words strong {
		color: var(--ink);
	}
	.photo {
		display: none;
		width: 100%;
		height: auto;
		aspect-ratio: 4 / 3;
		object-fit: cover;
		border-radius: var(--r-xl);
	}
	/* The form is the lead element: the one lifted surface on the page. */
	.card {
		display: grid;
		gap: var(--s-5);
		padding: var(--s-5);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-2);
		min-width: 0;
	}
	h2 {
		font-size: var(--t-lg);
		line-height: var(--lh-head);
	}
	@media (min-width: 1024px) {
		.try {
			grid-template-columns: minmax(0, 1fr) minmax(0, 30rem);
			gap: var(--s-12);
		}
		.intro {
			padding-top: var(--s-4);
		}
		.photo {
			display: block;
		}
		.card {
			padding: var(--s-8);
			position: sticky;
			top: var(--sticky-top);
		}
	}
</style>
