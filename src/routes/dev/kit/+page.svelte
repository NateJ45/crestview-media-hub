<script lang="ts">
	import {
		Button,
		Card,
		Field,
		EmptyState,
		Chip,
		ChipRow,
		StatusChip,
		Switch,
		Segmented,
		Badge,
		IconButton,
		Skeleton,
		ListRow,
		Sheet,
		ConfirmSheet,
		StatTile,
		ProgressBar,
		Menu,
		Table,
		PageHeader
	} from '#lib/components/ui/index.js';
	import { toast } from '#lib/toast.svelte.js';

	let text = $state('Sam');
	let seg = $state('a');
	let sheet = $state(false);
	let confirm = $state(false);
	let busy = $state(false);
</script>

<svelte:head><title>Kit gallery (dev)</title><meta name="robots" content="noindex" /></svelte:head>

<main class="kit">
	<PageHeader
		title="Component gallery"
		lede="Dev only. Every shared component in its states."
		status="Not shipped"
	/>

	<div class="grid">
		<Card title="Buttons">
			<div class="row">
				<Button>Primary</Button><Button variant="secondary">Secondary</Button><Button
					variant="quiet"
				>
					Quiet
				</Button><Button variant="danger">Danger</Button>
			</div>
			<div class="row">
				<Button size="sm">Small</Button><Button size="lg">Large</Button><Button icon="plus">
					With icon
				</Button><Button disabled>Disabled</Button>
				<Button
					{busy}
					busyLabel="Saving"
					onclick={() => {
						busy = true;
						setTimeout(() => (busy = false), 1500);
					}}
				>
					Busy demo
				</Button>
			</div>
			<div class="row">
				<IconButton icon="more" label="More" />
				<Menu
					label="Menu"
					items={[
						{ label: 'One', href: '#' },
						{ label: 'Two', href: '#' }
					]}
				/>
			</div>
		</Card>

		<Card title="Fields">
			<Field id="k1" label="Name" bind:value={text} hint="A first name is fine." />
			<Field id="k2" label="Email" type="email" value="" error="Enter an email address." />
			<Field
				id="k3"
				label="Kind"
				type="select"
				options={[
					{ value: 'a', label: 'Option A' },
					{ value: 'b', label: 'Option B' }
				]}
				value="a"
			/>
			<Field id="k4" label="Notes" type="textarea" rows={3} value="" optional />
			<Field id="k5" label="Disabled" value="Locked" disabled />
		</Card>

		<Card title="Chips, status, badges">
			<ChipRow label="Filters">
				<Chip label="All" selected count={12} /><Chip label="Mine" count={3} /><Chip label="Open" />
			</ChipRow>
			<div class="row">
				<StatusChip label="Not yet" /><StatusChip label="Waiting" tone="warn" /><StatusChip
					label="Quiet"
					variant="text"
				/><StatusChip label="Dashed" variant="dashed" />
			</div>
			<div class="row">
				<Badge>Neutral</Badge><Badge tone="info">Info</Badge><Badge tone="ok">OK</Badge><Badge
					tone="warn"
				>
					Warn
				</Badge><Badge tone="sound" dot>Sound</Badge>
			</div>
			<div class="row">
				<Segmented
					name="kseg"
					legend="Pick"
					bind:value={seg}
					options={[
						{ value: 'a', label: 'One' },
						{ value: 'b', label: 'Two' },
						{ value: 'c', label: 'Three' }
					]}
				/>
			</div>
		</Card>

		<Card title="Lists">
			<ul class="ui-list">
				<ListRow title="Sam" meta="Sound · next Sunday" href="#" />
				<ListRow title="Pat" facts={['Slides', 'Sunday 9:30', 'Hall']} href="#" current />
				<ListRow
					title="Jordan"
					meta="A long line of words that has to truncate nicely when the row is narrow"
					onclick={() => {}}
					selected
				/>
			</ul>
		</Card>

		<Card title="Numbers">
			<div class="row">
				<StatTile label="Sundays" value={42} hint="this year" /><StatTile
					label="Pending"
					value=""
					pending
				/>
			</div>
			<ProgressBar value={3} max={8} label="Course" />
			<ProgressBar value={0} max={8} label="Path" />
		</Card>

		<Card title="Empty and loading">
			<EmptyState title="Nothing here yet" icon="calendar">
				{#snippet action()}<Button size="sm">Add one</Button>{/snippet}
			</EmptyState>
			<EmptyState kind="filtered" onclear={() => {}} compact />
			<Skeleton variant="rows" lines={3} delay={0} />
		</Card>

		<Card title="Overlays and feedback">
			<div class="row">
				<Button variant="secondary" onclick={() => (sheet = true)}>Open sheet</Button>
				<Button variant="secondary" onclick={() => (confirm = true)}>Open confirm</Button>
				<Button variant="quiet" onclick={() => toast.show({ message: 'Saved', tone: 'ok' })}>
					Toast ok
				</Button>
			</div>
		</Card>

		<Card title="Table">
			<Table caption="Sample">
				<thead><tr><th>Name</th><th>Role</th><th>Sundays</th></tr></thead>
				<tbody>
					<tr><td>Sam</td><td>Sound</td><td>12</td></tr>
					<tr><td>Pat</td><td>Slides</td><td>108</td></tr>
				</tbody>
			</Table>
		</Card>
	</div>
</main>

<Sheet bind:open={sheet} title="A sheet" subtitle="Quiet line under the title">
	<p>Body words go here.</p>
	{#snippet footer()}<Button onclick={() => (sheet = false)}>Done</Button>{/snippet}
</Sheet>
<ConfirmSheet
	bind:open={confirm}
	title="Archive this?"
	body="You can find it under Archived."
	confirmLabel="Archive"
	onconfirm={() => (confirm = false)}
	rows={[{ label: 'Who', value: 'Sam' }]}
/>

<style>
	.kit {
		padding: var(--gutter);
		max-inline-size: var(--measure-wide); /* raw-ok: dev gallery */
		margin: 0 auto;
	}
	.grid {
		display: grid;
		gap: var(--gutter);
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 24rem), 1fr));
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		align-items: center;
		margin-block: var(--s-2);
	}
</style>
