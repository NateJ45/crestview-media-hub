<script lang="ts">
	// The glossary A to Z (docs/REFERENCE.md "Glossary", DESIGN.md "Glossary terms"): a letter jump, then
	// every term with its meaning, longer note and link, one letter at a time. Each term sits at
	// #t-<id>, the address a card's "All terms" link and a search result open. "Find a word"
	// narrows the list as you type (terms and their other names, in the browser only); the
	// letter row is one scrolling line that stays under the app header on a phone and steps
	// aside while the field has words in it.
	import { EmptyState, Field } from '#lib/components/ui/index.js';
	import { termAnchor, type GlossaryTerm } from '#lib/glossary-match.js';

	let { terms }: { terms: GlossaryTerm[] } = $props();

	let find = $state('');
	const needle = $derived(find.trim().toLowerCase());
	const shown = $derived(
		needle
			? terms.filter(
					(t) =>
						t.term.toLowerCase().includes(needle) ||
						t.aliases.some((a) => a.toLowerCase().includes(needle))
				)
			: terms
	);

	const groups = $derived.by(() => {
		const out: { letter: string; terms: GlossaryTerm[] }[] = [];
		for (const t of shown) {
			const first = t.term.charAt(0).toUpperCase();
			const letter = /[A-Z]/.test(first) ? first : '#';
			const last = out[out.length - 1];
			if (last?.letter === letter) last.terms.push(t);
			else out.push({ letter, terms: [t] });
		}
		return out;
	});
	const external = (href: string) => /^https?:\/\//.test(href);
</script>

{#if terms.length > 1}
	<div class="find">
		<Field
			label="Find a word"
			id="glossary-find"
			type="search"
			icon="search"
			bind:value={find}
			maxlength={60}
			autocomplete="off"
			enterkeyhint="search"
		/>
		<p class="visually-hidden" role="status">
			{#if needle}{shown.length} {shown.length === 1 ? 'word' : 'words'}{/if}
		</p>
	</div>
{/if}

{#if groups.length > 1 && !needle}
	<nav class="jump" aria-label="Jump to a letter">
		{#each groups as g (g.letter)}
			<a href="#letter-{g.letter}">{g.letter}</a>
		{/each}
	</nav>
{/if}

{#if needle && shown.length === 0}
	<div class="none">
		<EmptyState
			variant="line"
			kind="filtered"
			title="No word matches"
			onclear={() => (find = '')}
		/>
	</div>
{/if}

<div class="list">
	{#each groups as g (g.letter)}
		<section aria-labelledby="letter-{g.letter}">
			<h2 id="letter-{g.letter}" class="letter">{g.letter}</h2>
			<dl>
				{#each g.terms as t (t.id)}
					<div class="term" id={termAnchor(t.id)}>
						<dt>
							{t.term}
							{#if t.aliases.length}<span class="aka">also {t.aliases.join(', ')}</span>{/if}
						</dt>
						<dd>
							<p>{t.short}</p>
							{#if t.more}<p class="more">{t.more}</p>{/if}
							{#if t.href}
								<a
									href={t.href}
									target={external(t.href) ? '_blank' : undefined}
									rel={external(t.href) ? 'noopener noreferrer' : undefined}
								>
									{t.hrefLabel || 'Read more'}{#if external(t.href)}<span class="visually-hidden">
											(opens another site)
										</span>{/if}
								</a>
							{/if}
						</dd>
					</div>
				{/each}
			</dl>
		</section>
	{/each}
</div>

<style>
	/* The letters and the list share one centred column. */
	.find,
	.none {
		max-width: 70ch;
		width: 100%;
		margin-inline: auto;
	}
	/* One scrolling line that follows you down the list on a phone; from 1024px the letters fit
	   on a line and stay where they are. */
	.jump {
		position: sticky;
		top: var(--rail-top, 0px);
		z-index: var(--z-sticky);
		display: flex;
		gap: var(--s-2);
		max-width: 70ch;
		width: 100%;
		margin-inline: auto;
		padding-block: var(--s-2);
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scrollbar-width: none;
		background: var(--bg);
	}
	.jump::-webkit-scrollbar {
		display: none;
	}
	@media (min-width: 1024px) {
		.jump {
			position: static;
			flex-wrap: wrap;
			overflow: visible;
			padding-block: 0;
			background: none;
		}
	}
	.jump a {
		flex: none;
		display: inline-grid;
		place-items: center;
		min-width: var(--tap);
		min-height: var(--tap);
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: var(--e-1);
		color: var(--acc);
		font-weight: var(--w-bold);
		text-decoration: none;
	}
	.jump a:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: -3px;
	}
	.list {
		display: flex;
		flex-direction: column;
		gap: var(--s-6);
		max-width: 70ch;
		width: 100%;
		margin-inline: auto;
	}
	.letter {
		margin: 0 0 var(--s-2);
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		/* Clears the sticky letter row on a phone. */
		scroll-margin-top: calc(var(--rail-top, 0px) + var(--tap) + var(--s-6));
	}
	dl {
		margin: 0;
		display: flex;
		flex-direction: column;
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: var(--e-1);
	}
	.term {
		padding: var(--s-4) var(--s-5);
		scroll-margin-top: calc(var(--rail-top, 0px) + var(--tap) + var(--s-6));
	}
	.term + .term {
		border-top: 1px solid var(--ln);
	}
	.term:target {
		background: var(--accbg);
	}
	dt {
		font-weight: var(--w-bold);
		font-size: var(--t-md);
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--s-3);
	}
	.aka {
		font-weight: var(--w-regular);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	dd {
		margin: var(--s-1) 0 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	dd p {
		margin: 0;
	}
	.more {
		color: var(--ink2);
	}
	dd a {
		align-self: flex-start;
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		color: var(--acc);
		font-weight: var(--w-bold);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
</style>
