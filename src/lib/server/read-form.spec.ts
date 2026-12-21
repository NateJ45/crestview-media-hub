import { describe, expect, it } from 'vitest';
import { readForm } from './read-form';

const post = (body: BodyInit, type?: string) =>
	new Request('https://hub.example.test/try', {
		method: 'POST',
		body,
		headers: type ? { 'content-type': type } : {}
	});

describe('readForm', () => {
	it('reads an ordinary form post', async () => {
		const f = await readForm(
			post('name=Sam&job=sound&job=cam', 'application/x-www-form-urlencoded')
		);
		expect(f?.get('name')).toBe('Sam');
		expect(f?.getAll('job')).toEqual(['sound', 'cam']);
	});
	it('answers null, never throws, for a post that is not a form', async () => {
		expect(await readForm(post('x', 'text/plain'))).toBeNull();
		expect(await readForm(post('{"a":1}', 'application/json'))).toBeNull();
		expect(await readForm(post('x'))).toBeNull();
		expect(await readForm(post('--nope', 'multipart/form-data; boundary=zzz'))).toBeNull();
	});
});
