import { call } from './core.js';
import { tool } from '../rig.mjs';
export const buildDeepDiveResult = (...a) => call('buildDeepDiveResult', ...a);
export const runDeepDive = (args) => tool('deep_dive', args);
