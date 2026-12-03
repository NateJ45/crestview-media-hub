<script lang="ts">
	// The glossary A to Z (README "Glossary", DESIGN.md "Glossary terms"): a letter jump, then
	// every term with its meaning, longer note and link, one letter at a time. Each term sits at
	// #t-<id>, the address a card's "All terms" link and a search result open.
	import { termAnchor, type GlossaryTerm } from '#lib/glossary.js';

	let { terms }: { terms: GlossaryTerm[] } = $props();

	const groups = $derived.by(() => {
		const out: { letter: string; terms: GlossaryTerm[] }[] = [];
		for (const t of terms) {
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

{#if groups.length > 1}
	<nav class="jump" aria-label="Jump to a letter">
		{#each groups as g (g.letter)}
			<a href="#letter-{g.letter}">{g.letter}</a>
		{/each}
	</nav>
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
	.jump {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		max-width: 70ch;
		width: 100%;
		margin-inline: auto;
	}
	.jump a {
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
		outline-offset: 2px;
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
		font-family: var(--serif);
		font-size: var(--t-xl);
		font-weight: var(--w-semi);
		scroll-margin-top: var(--s-6);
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
		scroll-margin-top: var(--s-6);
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
