<script lang="ts">
	// "Needs you" on Home, for leaders (DESIGN.md "Home, the calm page"): the first few things
	// waiting on them across the teams they lead, each with what it is, one line about it and the
	// one word it asks for. A row about one open job ("Sound is open on Sun, Jan 3") is settled here:
	// it opens the people who could take it in the side panel (`HomeFill`, DESIGN.md "Open places you
	// can press"). Every other decision, and "Remind me later", is on the full queue, `all`
	// (`/admin`). Streamed (`ui/Streamed`), so Home never waits on it: the heading and "See all" are
	// there from the first paint, over as many outlined rows as the list had last time.
	import { tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { Skeleton, Streamed } from '#lib/components/ui/index.js';
	import { HOME_NEEDS, type HomeNeedRow, type HomeNeedsData } from '#lib/home/home-needs.js';
	import { expand } from '#lib/motion.js';
	import type Panel from './HomeFill.svelte';
	import HomeSection from './HomeSection.svelte';

	let { needs }: { needs: { all: string; rows?: number; list: Promise<HomeNeedsData> } } = $props();
	const link = $derived({ href: needs.all, label: 'See all' });

	// The panel's code comes with the first row that can be filled, so nobody who leads nothing sends
	// for it.
	const code = () => import('./HomeFill.svelte').then((m) => m.default);
	let Fill = $state.raw<typeof Panel>();
	let fill = $state<Panel>();
	$effect(() => {
		needs.list
			.then(async (d) => {
				if (d.rows.some((r) => r.fill)) Fill = await code();
			})
			.catch(() => {});
	});
	/** The row just filled, hidden from the list it was pressed on until the new one lands. */
	let gone = $state.raw<{ id: string; from: HomeNeedRow[] } | null>(null);
	const left = (rows: HomeNeedRow[]) => rows.filter((r) => gone?.from !== rows || gone.id !== r.id);

	async function press(e: MouseEvent, r: HomeNeedRow) {
		// A new tab is the page that settles it.
		if (!r.fill || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
		e.preventDefault();
		const { slot, ...job } = r.fill;
		try {
			// A press in the first moment waits for the code, and opens the same panel.
			Fill ??= await code();
			await tick();
			fill?.open({ ...job, keys: [slot], id: r.id });
		} catch {
			void goto(r.href);
		}
	}
</script>

<div data-tour="home-needs">
	<Streamed
		value={needs.list}
		failed={(d) => !!d?.failed}
		words="This list did not load. See all opens it."
	>
		{#snippet outline()}
			<HomeSection title="Needs you" {link}>
				<div class="card">
					<Skeleton
						variant="words"
						lines={needs.rows ?? HOME_NEEDS}
						delay={0}
						label="Getting what needs you"
					/>
				</div>
			</HomeSection>
		{/snippet}
		{#snippet problem(said)}
			<HomeSection title="Needs you" {link}>
				<div class="card wait">{@render said()}</div>
			</HomeSection>
		{/snippet}
		{#snippet children(got)}
			{@const rows = left(got.rows)}
			{@const total = got.total - (got.rows.length - rows.length)}
			{#if Fill}
				<Fill
					bind:this={fill}
					stamp={needs}
					onfilled={(j) => (gone = { id: j.id, from: got.rows })}
				/>
			{/if}
			<HomeSection title="Needs you" count={total || undefined} {link}>
				<div class="card" data-panel-back>
					{#if rows.length}
						<ul>
							{#each rows as r (r.id)}
								<li transition:expand>
									<a
										href={r.href}
										aria-haspopup={r.fill ? 'dialog' : undefined}
										onclick={(e) => press(e, r)}
									>
										<span class="words">
											<span class="t">{r.title}</span>
											{#if r.detail}<span class="d">{r.detail}</span>{/if}
										</span>
										<span class="do">{r.action}</span>
									</a>
								</li>
							{/each}
						</ul>
					{:else}
						<p class="none">Nothing is waiting on you.</p>
					{/if}
				</div>
			</HomeSection>
		{/snippet}
	</Streamed>
</div>

<style>
	.card {
		background: var(--sf);
		border-radius: var(--r-lg);
		box-shadow: var(--ring);
		overflow: hidden;
	}
	.wait,
	.none {
		padding: var(--s-4);
	}
	.none {
		margin: 0;
		color: var(--ink2);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li + li {
		border-top: var(--ring-w-1) solid var(--ln);
	}
	a {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--btn-h-lg);
		padding: var(--s-3) var(--s-4);
		color: var(--ink);
		text-decoration: none;
	}
	a:hover {
		background: var(--sf2);
	}
	a:focus-visible {
		outline-offset: calc(var(--ring-w-3) * -1);
	}
	.words {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: var(--s-h);
	}
	.t {
		font-size: var(--t-base);
		overflow-wrap: anywhere;
	}
	/* One line, so a row is the height its outline said; the page the row opens has the rest. */
	.d {
		font-size: var(--t-sm);
		color: var(--ink2);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.do {
		flex: none;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--acc);
	}
</style>
