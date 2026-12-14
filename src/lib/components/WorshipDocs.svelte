<script lang="ts">
	// "This week's worship documents" (CMS 9): the planner's files for one Sunday, per service.
	// A PDF opens in the browser; a Word file downloads. A quiet note when none have come yet.
	import { serviceName } from '#lib/catalog.js';
	import Icon from '#lib/components/Icon.svelte';
	import { Badge, Card } from '#lib/components/ui/index.js';
	import { kindName, receivedLabel, WORSHIP_SERVICES, type WorshipWeek } from '#lib/worship.js';

	let {
		week,
		orderHref,
		bare = false
	}: {
		week: WorshipWeek;
		orderHref?: string;
		/** No card around it: for a panel that already has its own surface (This Sunday's inspector). */
		bare?: boolean;
	} = $props();

	const any = $derived(WORSHIP_SERVICES.some((s) => week.files[s].length));
	const fileKind = (ext: string) =>
		ext === 'pdf' ? 'PDF, opens here' : ext === 'docx' || ext === 'doc' ? 'Word file' : 'File';
</script>

{#snippet body()}
	{#if any}
		{#each WORSHIP_SERVICES.filter((s) => week.files[s].length) as s (s)}
			<div class="svc">
				<h3 class="svc-h">
					<Badge tone={s === 'Contemporary' ? 'svcC' : 'svcT'}>{serviceName(s)}</Badge>
				</h3>
				<ul class="files">
					{#each week.files[s] as f (f.id)}
						<li>
							<a
								class="file tap"
								href="/worship-team/{f.id}{f.ext === 'pdf' ? '' : '?download'}"
								target={f.ext === 'pdf' ? '_blank' : undefined}
								rel={f.ext === 'pdf' ? 'noopener' : undefined}
								download={f.ext === 'pdf' ? undefined : f.fileName}
							>
								<span class="ic" aria-hidden="true">
									<Icon name={f.kind === 'blocking' ? 'list' : 'book'} size={22} />
								</span>
								<span class="txt">
									<strong>{kindName(f.kind)}</strong>
									<span class="meta">{fileKind(f.ext)}</span>
								</span>
								<span class="go" aria-hidden="true">
									<Icon name={f.ext === 'pdf' ? 'external' : 'arrow-down'} size={20} />
								</span>
							</a>
						</li>
					{/each}
				</ul>
			</div>
		{/each}
		<p class="foot">
			{#if week.latest}Received {receivedLabel(week.latest)}.{/if}
			{#if orderHref && week.ordered.length}
				<a href={orderHref}>See the order with your cues</a>
			{/if}
		</p>
	{:else}
		<p class="calm">
			This Sunday's orders of worship are not here yet. Usually here by Wednesday evening.
		</p>
	{/if}
{/snippet}

{#if bare}
	<h2 class="bare-h">
		<Icon name="book" size={18} stroke={2.3} />This week's worship documents
	</h2>
	<div class="bare">{@render body()}</div>
{:else}
	<Card title="This week's worship documents" pad="flush">{@render body()}</Card>
{/if}

<style>
	.bare-h {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0 0 var(--s-2);
		font-size: var(--t-base);
		font-weight: var(--w-bold);
	}
	/* In the aside: room between the services, the files and the note, so the list does not read as
	   one block. */
	.bare .svc {
		padding: var(--s-3) 0 var(--s-4);
	}
	.bare .svc:first-child {
		padding-top: 0;
	}
	.bare .svc + .svc {
		margin-top: 0;
		padding-top: var(--s-4);
	}
	.bare .svc-h {
		margin-bottom: var(--s-3);
	}
	.bare .files {
		gap: var(--s-3);
	}
	.bare .foot {
		display: grid;
		gap: var(--s-2);
		padding: var(--s-4) 0 0;
		border-top: 1px solid var(--ln);
	}
	.bare .foot a {
		margin-left: 0;
		justify-self: start;
	}
	.bare .calm {
		padding: var(--s-2) 0;
	}
	.svc {
		padding: var(--s-4) var(--s-5) 0;
	}
	.svc + .svc {
		border-top: 1px solid var(--ln);
		margin-top: var(--s-3);
	}
	.svc-h {
		margin: 0 0 var(--s-2);
		font-size: inherit;
	}
	.files {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	.file {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--row-list);
		padding: var(--s-2) var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		color: var(--ink);
		text-decoration: none;
		background: var(--sf);
		transition:
			background-color var(--dur-1) var(--press),
			border-color var(--dur-1) var(--press),
			transform var(--dur-1) var(--press);
	}
	.file:hover {
		background: var(--sf2);
		border-color: var(--ln2, var(--ln));
	}
	.file:active {
		transform: scale(0.99);
	}
	.ic {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		flex: none;
		border-radius: var(--r-sm);
		background: var(--sf2);
		color: var(--ink2);
	}
	.txt {
		display: flex;
		flex-direction: column;
		min-width: 0;
		flex: 1;
	}
	.meta {
		color: var(--ink2);
		font-size: var(--t-sm, 0.95em);
	}
	.go {
		color: var(--ink2);
		flex: none;
	}
	.foot,
	.calm {
		margin: 0;
		padding: var(--s-4) var(--s-5);
		color: var(--ink2);
	}
	.foot a {
		display: inline-block;
		margin-left: var(--s-2);
		font-weight: var(--w-semi);
	}
	@media (prefers-reduced-motion: reduce) {
		.file {
			transition: none;
		}
		.file:active {
			transform: none;
		}
	}
</style>
