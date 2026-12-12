// What may travel on the chat socket (workers/realtime/src/chat.ts): the nudge, and the one
// frame a screen may send, the typing signal. Neither has a person or words in it.
import { describe, expect, it } from 'vitest';
import { chatNudge, typingFromScreen, typingNudge } from '../../workers/realtime/src/chat';

describe('the typing signal', () => {
	it('is a room id and nothing else', () => {
		expect(JSON.parse(typingNudge('team:av'))).toEqual({ type: 'typing', room: 'team:av' });
		expect(Object.keys(JSON.parse(typingNudge('team:av'))).sort()).toEqual(['room', 'type']);
	});

	it('is passed on from a screen only for the room its ticket named', () => {
		const frame = JSON.stringify({ type: 'typing', room: 'team:av' });
		expect(typingFromScreen(frame, 'team:av')).toBe(typingNudge('team:av'));
		expect(typingFromScreen(frame, 'team:creative')).toBeNull();
		expect(typingFromScreen(frame, null)).toBeNull();
	});

	it('drops anything with a person, words or any other key in it', () => {
		const send = (o: object) => typingFromScreen(JSON.stringify(o), 'team:av');
		expect(send({ type: 'typing', room: 'team:av', name: 'Sam' })).toBeNull();
		expect(send({ type: 'typing', room: 'team:av', body: 'hello there' })).toBeNull();
		expect(send({ type: 'chat', room: 'team:av', rev: 3 })).toBeNull();
		expect(send({ type: 'typing' })).toBeNull();
		expect(typingFromScreen('not json', 'team:av')).toBeNull();
		expect(typingFromScreen('[]', 'team:av')).toBeNull();
		expect(typingFromScreen(new ArrayBuffer(4), 'team:av')).toBeNull();
		expect(typingFromScreen('x'.repeat(500), 'team:av')).toBeNull();
	});

	it('leaves the message nudge as it was: a room and a counter', () => {
		expect(JSON.parse(chatNudge({ room: 'team:av', rev: 4, name: 'Sam' })!)).toEqual({
			type: 'chat',
			room: 'team:av',
			rev: 4
		});
	});
});
