<script lang="ts">
	import JoinFormLink from '#lib/components/public/JoinFormLink.svelte';
	import TryForm from '#lib/components/public/TryForm.svelte';
	import { photoSrc, photoSrcset, photos } from '#lib/content/photos.js';
	import { coordinatorList } from '#lib/content/involved.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const who = coordinatorList();
	const next = [
		{
			title: 'Tell us who you are',
			text: 'Three fields. Your name, how to reach you, and the job you are curious about.'
		},
		{
			title: `${who} gets in touch`,
			text: 'One of them finds a Sunday that suits you. You pick the date.'
		},
		{
			title: 'You sit beside someone for one service',
			text: 'Watch, ask anything, have a go if you like. Then you decide if it is for you.'
		}
	];
</script>

<svelte:head>
	<title>Try a Sunday · Crestview Media Team</title>
	<meta
		name="description"
		content="Sit beside someone on the Crestview Media Team for one service. No experience needed, nothing to sign."
	/>
</svelte:head>

<div class="page-wrap">
	<div class="try">
		<div class="intro">
			<h1>Try a Sunday</h1>
			<p class="lede">
				One service, sitting beside someone who knows the job. No experience needed, nothing to
				sign, and no pressure to come back.
			</p>
			<ol class="next">
				{#each next as n, i (n.title)}
					<li>
						<span class="n" aria-hidden="true">{i + 1}</span>
						<span class="words"><strong>{n.title}</strong><span>{n.text}</span></span>
					</li>
				{/each}
			</ol>
			<img
				class="photo"
				src={photoSrc(photos.visitor)}
				srcset={photoSrcset(photos.visitor)}
				sizes="(min-width: 1024px) 40vw, 100vw"
				alt={photos.visitor.alt}
				width={photos.visitor.width}
				height={photos.visitor.height}
				loading="lazy"
				decoding="async"
			/>
		</div>

		<section class="card" aria-labelledby="try-form-h">
			<h2 id="try-form-h">Tell us who you are</h2>
			<TryForm
				values={form?.values}
				errors={form?.errors}
				problem={form?.problem ?? null}
				job={data.job}
			/>
		</section>
	</div>
	<JoinFormLink />
</div>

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
		font-weight: 600;
		font-size: var(--t-display);
		line-height: 1.05;
		letter-spacing: -0.01em;
	}
	.lede {
		max-width: 34rem;
		font-size: var(--t-md);
		line-height: 1.5;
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
		font-weight: 700;
	}
	.words {
		display: grid;
		gap: 2px;
		line-height: 1.45;
		color: var(--ink2);
	}
	.words strong {
		color: var(--ink);
	}
	.photo {
		display: none;
		width: 100%;
		height: auto;
		aspect-ratio: 16 / 9;
		object-fit: cover;
		border-radius: var(--r-lg);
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
		line-height: 1.2;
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
			top: calc(var(--top-h) + var(--s-6));
		}
	}
</style>
