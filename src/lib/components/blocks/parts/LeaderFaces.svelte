<script lang="ts">
	// "Who to look for" under a questions block's note: a face, a first name and a role for each
	// leader, so a visitor told to "find Jess or Nathan after any service" knows who to look for.
	// Names come from where the note's token does (Setup C10 for the AV leaders, Hub settings for
	// the Creative leads); faces are Hub settings' leader photos, already cut down on the server
	// to public-ready library pictures (`leader-faces.ts`). A name with none draws the panel
	// (PhotoPlaceholder: colour and icon, no words). No contact details, ever: the form is the
	// way to write to them.
	import { page } from '$app/state';
	import type { LeaderGroup } from '#lib/blocks/types.js';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import {
		coordinators as fallbackNames,
		creativeLeads,
		worshipLeads
	} from '#lib/content/involved.js';
	import type { Photo } from '#lib/content/photos.js';

	let { group, id }: { group: LeaderGroup; id: string } = $props();

	const ROLE: Record<LeaderGroup, string> = {
		coordinators: 'AV leader',
		creativeLeads: 'Creative lead',
		worshipLeads: 'Worship leader'
	};
	const names = $derived<string[]>(
		group === 'creativeLeads'
			? (page.data.settings?.creativeLeads ?? creativeLeads)
			: group === 'worshipLeads'
				? (page.data.settings?.worshipLeads ?? worshipLeads)
				: (page.data.coordinators ?? fallbackNames)
	);
	const faces = $derived<Record<string, Photo>>(page.data.leaderFaces ?? {});
</script>

{#if names.length}
	<div class="who">
		<p class="label" id="{id}-who">Who to look for</p>
		<ul aria-labelledby="{id}-who">
			{#each names as name (name)}
				<li>
					<span class="face">
						<PhotoPlaceholder
							icon="user"
							photo={faces[name] ? { ...faces[name], alt: '' } : undefined}
							sizes="4.5rem"
							height="100%"
						/>
					</span>
					<span class="words">
						<span class="name">{name}</span>
						<span class="role">{ROLE[group]}</span>
					</span>
				</li>
			{/each}
		</ul>
	</div>
{/if}

<style>
	.who {
		display: grid;
		gap: var(--s-2);
		min-width: 0;
	}
	.label {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--pub-quiet);
	}
	/* One even row: each face over its name and role, so three leaders never break two and
	   one (2026-12-05 polish pass). The row wraps only when a fourth would not fit. A column grows
	   to its role's words when there is room, so "Worship leader" is one line: `auto-fit`, as the
	   columns nobody stands in would keep that room. */
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(4.5rem, max-content));
		gap: var(--pub-grid-gap) var(--s-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		justify-items: start;
		align-content: start;
		gap: var(--s-2);
		min-width: 0;
	}
	.face {
		flex: none;
		width: 4.5rem;
		aspect-ratio: 1;
		border-radius: 50%;
		overflow: hidden;
		background: var(--pub-tint);
	}
	.face :global(img),
	.face :global(.ph) {
		display: block;
		width: 100%;
		height: 100%;
		min-height: 0;
		border-radius: 0;
		object-fit: cover;
	}
	/* The drawn panel at face size: no viewfinder corners, the icon disc filling the circle. */
	.face :global(.frame) {
		width: 100%;
		height: 100%;
		aspect-ratio: auto;
	}
	.face :global(.corner) {
		display: none;
	}
	.face :global(.disc) {
		width: 100%;
		height: 100%;
		box-shadow: none;
		background: transparent;
	}
	.face :global(.disc svg) {
		width: 55%;
		height: 55%;
	}
	.words {
		display: grid;
		min-width: 0;
	}
	.name {
		font-weight: var(--w-semi);
		color: var(--pub-ink);
	}
	.role {
		font-size: var(--t-sm);
		color: var(--pub-quiet);
	}
</style>
