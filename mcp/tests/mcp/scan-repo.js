import { call } from './core.js';
import { tool } from '../rig.mjs';
export const buildScanResult = (...a) => call('buildScanResult', ...a);
export const runScanRepo = (args) => tool('scan_repo', args);
