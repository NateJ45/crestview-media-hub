<script lang="ts">
	// Who knows what: one row per person, one column per live course, each cell in words
	// (a Badge beside the words for Passed and Exam to take). Scrolls sideways inside its own box.
	import { Badge, EmptyState, Table } from '#lib/components/ui/index.js';

	type Cell = { words: string; tone: 'ok' | 'info' | 'neutral' };
	let {
		grid
	}: {
		grid: {
			courses: { slug: string; title: string; passedBy: string }[];
			rows: { person: string; cells: Cell[]; total: string }[];
		};
	} = $props();
</script>

<div class="stack">
	<p class="adm-meta">
		Where each person is in each published course. Passing the final exam is what counts. Scroll
		sideways to see every course.
	</p>
	{#if grid.courses.length === 0}
		<EmptyState title="No courses are published yet" icon="book">
			Publish a course on the Courses page and it shows up here.
		</EmptyState>
	{:else}
		<div class="grid" role="region" aria-label="Courses by person" tabindex="-1">
			<Table caption="Course progress, one row per person" captionHidden>
				<thead>
					<tr>
						<th scope="col" class="who">Person</th>
						{#each grid.courses as c (c.slug)}
							<th scope="col" class="course">
								{c.title}<br /><span class="adm-meta">{c.passedBy}</span>
							</th>
						{/each}
						<th scope="col">Total</th>
					</tr>
				</thead>
				<tbody>
					{#each grid.rows as r (r.person)}
						<tr>
							<th scope="row" class="who">
								<a href={`/admin/people/${encodeURIComponent(r.person)}`}>{r.person}</a>
							</th>
							{#each r.cells as cell, i (grid.courses[i].slug)}
								<td>
									{#if cell.tone === 'neutral'}
										{cell.words}
									{:else}
										<Badge tone={cell.tone} dot={cell.tone === 'ok'}>{cell.words}</Badge>
									{/if}
								</td>
							{/each}
							<td>{r.total}</td>
						</tr>
					{/each}
				</tbody>
			</Table>
		</div>
	{/if}
</div>

<style>
	.grid :global(td),
	.grid :global(th) {
		white-space: nowrap;
	}
	.grid :global(th.course) {
		white-space: normal;
		min-width: 9rem;
	}
	.grid :global(.who) {
		position: sticky;
		left: 0;
		background: var(--sf);
		min-width: 7rem;
	}
</style>
