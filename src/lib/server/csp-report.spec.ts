import { describe, expect, it } from 'vitest';
import {
	MAX_REPORTS,
	MAX_REPORT_BYTES,
	blockedOf,
	parseCspReports,
	readReportBody
} from './csp-report.js';

const post = (body: string, type: string) =>
	new Request('https://hub.example/csp-report', {
		method: 'POST',
		headers: { 'content-type': type },
		body
	});

describe('blockedOf', () => {
	it('keeps only the origin, never a path or query', () => {
		expect(blockedOf('https://evil.example/x.js?token=abc&name=Sam')).toBe('https://evil.example');
		expect(blockedOf('wss://realtime.example/ws?who=1')).toBe('wss://realtime.example');
		expect(blockedOf('inline')).toBe('inline');
		expect(blockedOf('eval')).toBe('eval');
		expect(blockedOf('data:image/png;base64,AAAA')).toBe('data:');
		expect(blockedOf('blob:https://hub.example/1234')).toBe('blob:');
		expect(blockedOf('')).toBe('none');
		expect(blockedOf(42)).toBe('none');
		expect(blockedOf('not a url')).toBe('other');
	});
});

describe('parseCspReports', () => {
	it('reads the report-uri shape', () => {
		const lines = parseCspReports({
			'csp-report': {
				'document-uri': 'https://hub.example/admin/people/Sam%20Example?x=1',
				'violated-directive': "script-src-elem 'self'",
				'blocked-uri': 'https://cdn.example/lib.js?v=1',
				disposition: 'report'
			}
		});
		expect(lines).toEqual([
			{ csp: 'script-src-elem', blocked: 'https://cdn.example', mode: 'report' }
		]);
		// The page address never reaches the line.
		expect(JSON.stringify(lines)).not.toContain('Sam');
	});

	it('reads the report-to shape and ignores other report types', () => {
		const lines = parseCspReports([
			{
				type: 'csp-violation',
				body: {
					documentURL: 'https://hub.example/my?secret=1',
					effectiveDirective: 'connect-src',
					blockedURL: 'wss://other.example/ws',
					disposition: 'enforce',
					sample: 'console.log(1)'
				}
			},
			{ type: 'deprecation', body: { id: 'x' } },
			null,
			'junk'
		]);
		expect(lines).toEqual([
			{ csp: 'connect-src', blocked: 'wss://other.example', mode: 'enforce' }
		]);
	});

	it('caps the number of reports and cleans odd directives', () => {
		const many = Array.from({ length: MAX_REPORTS + 5 }, () => ({
			type: 'csp-violation',
			body: { effectiveDirective: '<script>', blockedURL: 'inline' }
		}));
		const lines = parseCspReports(many);
		expect(lines).toHaveLength(MAX_REPORTS);
		expect(lines[0].csp).toBe('unknown');
	});
});

describe('readReportBody', () => {
	it('accepts only the two report types, as JSON, under the size cap', async () => {
		expect(await readReportBody(post('{"csp-report":{}}', 'application/csp-report'))).toEqual({
			'csp-report': {}
		});
		expect(await readReportBody(post('[]', 'application/reports+json'))).toEqual([]);
		expect(await readReportBody(post('{}', 'text/plain'))).toBeNull();
		expect(await readReportBody(post('{nope', 'application/csp-report'))).toBeNull();
		const big = JSON.stringify({ pad: 'x'.repeat(MAX_REPORT_BYTES) });
		expect(await readReportBody(post(big, 'application/csp-report'))).toBeNull();
	});
});
