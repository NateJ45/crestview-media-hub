<script lang="ts">
	// The film strip under the reel hero: the AV jobs as photo tiles with the job's colour
	// bar, each linking to its tab on the jobs page. A plain list of links (a row of four from
	// 768px, a scroll-snap strip on phones), so no buttons are needed.
	import { page } from '$app/state';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import { jobIcon } from '#lib/content/jobs.js';
	import { jobItems } from '#lib/content/pages/shared.js';

	const jobs = jobItems();
</script>

<section class="strip" aria-label="The AV jobs">
	<ul role="list">
		{#each jobs as job (job.key)}
			<li>
				<a class="tile" href="#jobs">
					<span class="shot">
						<PhotoPlaceholder
							tone={job.key}
							icon={jobIcon[job.key]}
							photo={resolvePhoto(job.photo, page.data.libraryPhotos)}
							sizes="(min-width: 768px) 24vw, 70vw"
						/>
					</span>
					<span class="bar" style:background="var(--{job.key})"></span>
					<span class="name">{job.name}</span>
				</a>
			</li>
		{/each}
	</ul>
</section>

<style>
	.strip {
		position: relative;
		background: var(--chrome);
		padding: calc(var(--s-6) + var(--s-2h)) 0;
	}
	/* The sprocket holes of a film strip, top and bottom. */
	.strip::before,
	.strip::after {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		height: 8px;
		background: repeating-linear-gradient(
			90deg,
			color-mix(in srgb, var(--white) 22%, transparent) 0 14px,
			transparent 14px 30px
		);
	}
	.strip::before {
		top: var(--s-3);
	}
	.strip::after {
		bottom: var(--s-3);
	}
	ul {
		list-style: none;
		margin: 0 auto;
		padding: 0 var(--pub-gutter);
		max-width: calc(var(--pub-max) + 2 * var(--pub-gutter));
		display: flex;
		gap: var(--gutter);
		overflow-x: auto;
		scroll-snap-type: x mandatory;
		scroll-padding-inline: var(--pub-gutter);
		scrollbar-width: thin;
	}
	li {
		flex: 0 0 min(70vw, 280px);
		scroll-snap-align: start;
	}
	.tile {
		display: grid;
		overflow: hidden;
		border-radius: var(--r-lg);
		background: var(--sf);
		color: var(--ink);
		text-decoration: none;
		transition:
			transform var(--dur-2) var(--ease-out),
			box-shadow var(--dur-2) var(--ease-out);
	}
	.tile:active {
		transform: scale(0.985);
	}
	.tile:focus-visible {
		outline: 3px solid var(--white);
		outline-offset: 3px;
	}
	.shot {
		aspect-ratio: 4 / 3;
		overflow: hidden;
	}
	.shot :global(.photo),
	.shot :global(.ph) {
		border-radius: 0;
	}
	.bar {
		height: 6px;
	}
	.name {
		display: flex;
		align-items: center;
		min-height: var(--tap);
		padding: var(--s-2) var(--s-4);
		font-size: var(--t-md);
		font-weight: var(--w-bold);
	}
	@media (hover: hover) {
		.tile:hover {
			transform: translateY(var(--lift));
			box-shadow: var(--e-2);
		}
	}
	@media (min-width: 720px) {
		ul {
			overflow: visible;
		}
		li {
			flex: 1 1 0;
			min-width: 0;
		}
	}
</style>
