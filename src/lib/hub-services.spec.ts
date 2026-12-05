import { describe, expect, it } from 'vitest';
import { HUB_SERVICES, requiredSecrets, SERVICE_STATE, serviceState } from './hub-services';

const service = (key: string) => HUB_SERVICES.find((s) => s.key === key)!;
const none = () => false;
const all = () => true;

describe('serviceState', () => {
	it('a service with no settings of its own is ready', () => {
		expect(serviceState(service('songSummary'), false, none, false)).toEqual({
			state: 'ready',
			canSwitchOn: true
		});
	});

	it('a service whose settings are missing waits for an admin and cannot go on', () => {
		expect(serviceState(service('pcoExtras'), false, none, true)).toEqual({
			state: 'setup',
			canSwitchOn: false
		});
		const half = (n: string) => n === 'PCO_APP_ID';
		expect(serviceState(service('pcoExtras'), false, half, true).canSwitchOn).toBe(false);
		expect(serviceState(service('pcoExtras'), false, all, true).state).toBe('ready');
	});

	it('an optional setting never holds a service back', () => {
		expect(requiredSecrets(service('monitor').secrets)).toEqual([]);
		expect(serviceState(service('monitor'), false, none, false).canSwitchOn).toBe(true);
	});

	it('the stage message waits for the booth PC, whatever the Worker holds', () => {
		expect(serviceState(service('stageMessage'), false, all, false)).toEqual({
			state: 'bridge',
			canSwitchOn: false
		});
		expect(serviceState(service('stageMessage'), false, none, true).state).toBe('ready');
	});

	it('a service that is on reads On, so it can always be switched off', () => {
		expect(serviceState(service('pcoExtras'), true, none, false).state).toBe('on');
	});

	it('the words a leader reads never carry a setting name', () => {
		for (const words of Object.values(SERVICE_STATE)) expect(words).not.toMatch(/[A-Z]{2,}_/);
	});
});
