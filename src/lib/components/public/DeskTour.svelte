<script lang="ts">
	// Learn: "A tour of the desk". A detailed drawing of each tool, laid out from the makers'
	// manuals (components/desk/DeskPro, DeskX32, DeskAtem; no screenshots or logos), with
	// numbered spots, and the same spots as a numbered list, so it reads without tapping. The
	// one button that matters wears a ring. Under the drawing, a freely licensed photo of the
	// same model where one exists (desk-tour.ts `photo`, credited). Phone first: the drawing,
	// then the list; from 1024px the list sits beside the drawing.
	import Badge from '#lib/components/ui/Badge.svelte';
	import DeskAtem from '#lib/components/desk/DeskAtem.svelte';
	import DeskPro from '#lib/components/desk/DeskPro.svelte';
	import DeskX32 from '#lib/components/desk/DeskX32.svelte';
	import { desks, deskTourChecked, type DeskKey } from '#lib/content/desk-tour.js';

	let current = $state<DeskKey>('pp');
	let picked = $state<number | null>(null);
	const desk = $derived(desks.find((d) => d.key === current)!);
	const keySpot = $derived(desk.spots.find((s) => s.key)!);
	const tall = $derived(current === 'x32');

	function choose(k: DeskKey) {
		current = k;
		picked = null;
	}
	function pick(n: number) {
		picked = picked === n ? null : n;
	}
</script>

<div class="tour">
	<div class="tabs" role="group" aria-label="Choose a desk">
		{#each desks as d (d.key)}
			<button
				type="button"
				class="tab"
				class:on={current === d.key}
				aria-pressed={current === d.key}
				style:--j="var(--{d.job})"
				style:--jbg="var(--{d.job}bg)"
				onclick={() => choose(d.key)}
			>
				<span class="sq" aria-hidden="true"></span>{d.tab}
			</button>
		{/each}
	</div>

	<div class="body">
		<div class="stack" class:with-photo={!!desk.photo}>
			<figure
				class="art"
				aria-label="{desk.name}, drawn from the maker's manual, with numbered parts"
			>
				<div class="frame" style:aspect-ratio={desk.ratio} class:tall>
					{#if current === 'pp'}
						<DeskPro />
					{:else if current === 'x32'}
						<DeskX32 />
					{:else}
						<DeskAtem />
					{/if}

					<!-- A spot with `at` sits beside a small part and points at it, so it never hides it. -->
					<svg class="leads" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
						{#each desk.spots.filter((s) => s.at) as s (s.n)}
							<line x1={s.x} y1={s.y} x2={s.at![0]} y2={s.at![1]} class="halo" />
							<line x1={s.x} y1={s.y} x2={s.at![0]} y2={s.at![1]} class="lead" />
						{/each}
					</svg>
					{#each desk.spots.filter((s) => s.at) as s (s.n)}
						<span class="dot" style:left="{s.at![0]}%" style:top="{s.at![1]}%" aria-hidden="true"
						></span>
					{/each}

					{#each desk.spots as s (s.n)}
						<button
							type="button"
							class="spot"
							class:key={s.key}
							class:picked={picked === s.n}
							style:left="{s.x}%"
							style:top="{s.y}%"
							aria-label="{s.n}. {s.title}"
							aria-controls="desk-spot-{desk.key}-{s.n}"
							aria-expanded={picked === s.n}
							onclick={() => pick(s.n)}
						>
							{s.n}
						</button>
						<!-- Under 480px a drawing is too small for 44px targets: the numbers become
						     labels and the list rows below (44px) are the way in. -->
						<span
							class="spot tag"
							class:key={s.key}
							class:picked={picked === s.n}
							style:left="{s.x}%"
							style:top="{s.y}%"
							aria-hidden="true"
						>
							{s.n}
						</span>
					{/each}
				</div>
				<figcaption>
					{#if !deskTourChecked}<Badge tone="warn">Being checked</Badge>{/if}
					<span>{desk.from}</span>
				</figcaption>
			</figure>
			{#if desk.photo}
				{@const p = desk.photo}
				<!-- The real thing: a freely licensed photo of the same model, credited. Eager: lazy
				     loading does not fire inside the folded section on /learn. -->
				<figure class="photo">
					<img
						src="/desk/{p.name}-800.webp"
						srcset="/desk/{p.name}-800.webp 800w, /desk/{p.name}-1600.webp 1600w"
						sizes="(min-width: 1024px) 45vw, 100vw"
						width={p.width}
						height={p.height}
						alt={p.alt}
						loading="eager"
						decoding="async"
					/>
					<figcaption>
						<span><strong>The real thing.</strong> The same model, photographed elsewhere.</span>
						<span class="credit">
							Photo: <a href={p.source} target="_blank" rel="noopener">
								{p.author}<span class="visually-hidden"> (opens in a new tab)</span>
							</a>,
							<a href={p.licenceUrl} target="_blank" rel="noopener">
								{p.licence}<span class="visually-hidden"> (opens in a new tab)</span>
							</a>, cropped.
						</span>
					</figcaption>
				</figure>
			{/if}
		</div>

		<div class="side">
			<h3 class="name">{desk.name}</h3>
			<p class="what">{desk.what}</p>
			<p class="one">
				<span class="ring" aria-hidden="true">{keySpot.n}</span>
				<!-- Names it and points at its number: the list says what it does, once. -->
				<span>
					<strong>The one button that matters: {keySpot.title}.</strong> It is number {keySpot.n}
					in the list.
				</span>
			</p>
			<ol class="spots">
				{#each desk.spots as s (s.n)}
					<li id="desk-spot-{desk.key}-{s.n}" class:picked={picked === s.n}>
						<button type="button" class="row-btn" onclick={() => pick(s.n)}>
							<span class="num" class:key={s.key} aria-hidden="true">{s.n}</span>
							<span class="t">{s.title}</span>
						</button>
						<p class="txt">{s.text}</p>
					</li>
				{/each}
			</ol>
		</div>
	</div>
</div>

<style>
	.tabs {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin-bottom: var(--s-5);
	}
	.tab {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		padding: 0 var(--s-5);
		border: 0;
		border-radius: var(--r-pill);
		background: var(--sf);
		box-shadow: var(--ring-firm);
		color: var(--ink);
		font: 600 var(--t-base) / 1 var(--sans);
		cursor: pointer;
		transition:
			background var(--dur-1) var(--press),
			box-shadow var(--dur-1) var(--press),
			transform var(--dur-1) var(--press);
	}
	.tab:active {
		transform: scale(0.97);
	}
	.tab.on {
		background: var(--jbg);
		color: var(--j);
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--j);
	}
	.sq {
		width: 10px;
		height: 10px;
		border-radius: var(--r-hair);
		background: var(--j);
	}
	.body {
		display: grid;
		gap: var(--s-6);
	}
	/* From 1024px the drawing takes the full width (its small parts need the size) and the
	   words sit under it: the name and the one button on the left, the numbered list beside. */
	@media (min-width: 1024px) {
		.stack.with-photo {
			grid-template-columns: minmax(0, 6fr) minmax(0, 5fr);
			align-items: start;
		}
		.side {
			display: grid;
			grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
			grid-template-rows: auto auto 1fr;
			column-gap: var(--s-8);
			align-items: start;
		}
		.side > :not(.spots) {
			grid-column: 1;
		}
		.spots {
			grid-column: 2;
			grid-row: 1 / span 3;
			margin-top: 0;
		}
	}
	figure {
		margin: 0;
	}
	.stack {
		display: grid;
		gap: var(--s-6);
		min-width: 0;
	}
	.photo img {
		display: block;
		width: 100%;
		height: auto;
		border-radius: var(--r-sm);
		background: var(--hw-body);
	}
	.photo figcaption {
		margin-top: var(--s-3);
	}
	.credit {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.credit a {
		color: inherit;
	}
	.frame {
		position: relative;
	}
	.frame.tall {
		max-width: 560px;
	}
	.leads {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
		pointer-events: none;
	}
	.leads line {
		vector-effect: non-scaling-stroke;
		stroke-linecap: round;
	}
	.halo {
		stroke: var(--sf);
		stroke-width: 5;
	}
	.lead {
		stroke: var(--acc);
		stroke-width: 2;
	}
	.dot {
		position: absolute;
		translate: -50% -50%;
		width: var(--s-3);
		height: var(--s-3);
		border-radius: 50%;
		background: var(--acc);
		box-shadow: 0 0 0 var(--ring-w-2) var(--sf);
		pointer-events: none;
	}
	/* The numbered spots: 44px targets over the drawing. */
	.spot {
		position: absolute;
		translate: -50% -50%;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: var(--acc);
		color: var(--btnink);
		font: 700 var(--t-base) / 1 var(--sans);
		box-shadow: /* raw-ok: ring or edge in a per-element colour or width; no ring token takes a colour (reported for wave 2) */
			0 0 0 3px var(--sf),
			var(--e-2);
		cursor: pointer;
		transition:
			transform var(--dur-1) var(--press),
			box-shadow var(--dur-2) var(--ease-out);
	}
	.tag {
		display: none;
	}
	@media (max-width: 479.98px) {
		button.spot {
			display: none;
		}
		.tag {
			display: grid;
			width: var(--s-6);
			height: var(--s-6);
			font-size: var(--t-xs);
			pointer-events: none;
		}
		.tag.key {
			animation: none;
			box-shadow: /* raw-ok: ring or edge in a per-element colour or width; no ring token takes a colour (reported for wave 2) */
				0 0 0 2px var(--sf),
				0 0 0 4px var(--warn);
		}
	}
	.spot:active {
		transform: scale(0.94);
	}
	.spot.key {
		box-shadow: /* raw-ok: ring or edge in a per-element colour or width; no ring token takes a colour (reported for wave 2) */
			0 0 0 3px var(--sf),
			0 0 0 7px var(--warn),
			var(--e-2);
	}
	.spot.picked {
		background: var(--sky);
	}
	@media (prefers-reduced-motion: no-preference) {
		.spot.key {
			animation: ring 2.4s var(--ease-in-out) infinite;
		}
	}
	@keyframes ring {
		50% {
			box-shadow: /* raw-ok: ring or edge in a per-element colour or width; no ring token takes a colour (reported for wave 2) */
				0 0 0 3px var(--sf),
				0 0 0 11px color-mix(in srgb, var(--warn) 40%, transparent),
				var(--e-2);
		}
	}
	figcaption {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		margin-top: var(--s-4);
		color: var(--ink2);
	}

	.name {
		font-family: var(--sans);
		font-weight: var(--w-bold);
		font-size: var(--t-lg);
	}
	.what {
		margin-top: var(--s-2);
		color: var(--ink2);
	}
	.one {
		display: flex;
		max-width: 38rem;
		gap: var(--s-3);
		margin-top: var(--s-4);
		padding: var(--s-4);
		border-radius: var(--r-sm);
		background: var(--warnbg);
		color: var(--ink);
	}
	.ring {
		flex: none;
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border-radius: 50%;
		background: var(--acc);
		color: var(--btnink);
		font-weight: var(--w-bold);
		box-shadow: 0 0 0 var(--ring-w-3) var(--warn);
	}
	.spots {
		list-style: none;
		margin: var(--s-5) 0 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	.spots li {
		border-radius: var(--r-sm);
		padding: var(--s-2) var(--s-3) var(--s-3);
		transition: background var(--dur-2) var(--ease-out);
	}
	.spots li.picked {
		background: var(--skybg);
	}
	.row-btn {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--tap);
		width: 100%;
		padding: 0;
		border: 0;
		background: none;
		color: var(--ink);
		font: 700 var(--t-base) / 1.3 var(--sans);
		text-align: left;
		cursor: pointer;
	}
	.num {
		flex: none;
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border-radius: 50%;
		background: var(--accbg);
		color: var(--acc);
		font-weight: var(--w-bold);
	}
	.num.key {
		box-shadow: 0 0 0 var(--ring-w-2) var(--warn);
	}
	.txt {
		max-width: var(--measure-read);
		padding-left: calc(var(--s-8) + var(--s-3));
		color: var(--ink2);
	}
</style>
