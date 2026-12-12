// Unsent messages go out in the order they were written (src/lib/chat-queue.ts).
import { describe, expect, it } from 'vitest';
import { drainQueue, waitingToSend, type Sent } from './chat-queue';

const item = (key: number, queued = true) => ({ key, queued });

describe('the offline queue', () => {
	it('lists only the held messages, oldest first', () => {
		expect(waitingToSend([item(3), item(1), item(2, false)]).map((p) => p.key)).toEqual([1, 3]);
	});

	it('sends them in the order they were written', async () => {
		const order: number[] = [];
		const r = await drainQueue([item(3), item(1), item(2)], async (p) => {
			order.push(p.key);
			return 'sent';
		});
		expect(order).toEqual([1, 2, 3]);
		expect(r).toEqual({ sent: [1, 2, 3], refused: [], left: [] });
	});

	it('waits for each one, so a later message never overtakes an earlier one', async () => {
		let busy = 0;
		let overlap = false;
		await drainQueue([item(1), item(2)], async () => {
			busy++;
			overlap ||= busy > 1;
			await new Promise((r) => setTimeout(r, 1));
			busy--;
			return 'sent';
		});
		expect(overlap).toBe(false);
	});

	it('stops at the first one that has to keep waiting and leaves the rest in order', async () => {
		const tries: number[] = [];
		const r = await drainQueue([item(1), item(2), item(3), item(4)], async (p) => {
			tries.push(p.key);
			return (p.key === 2 ? 'queued' : 'sent') as Sent;
		});
		expect(tries).toEqual([1, 2]);
		expect(r).toEqual({ sent: [1], refused: [], left: [2, 3, 4] });
	});

	it('does not let a refused message hold the others back', async () => {
		const r = await drainQueue([item(1), item(2), item(3)], async (p) =>
			p.key === 2 ? 'refused' : 'sent'
		);
		expect(r).toEqual({ sent: [1, 3], refused: [2], left: [] });
	});
});
