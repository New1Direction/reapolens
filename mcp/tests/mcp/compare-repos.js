import { call } from './core.js';
import { tool } from '../rig.mjs';
export const validateCompareArgs = (args = {}) => call('validateCompareArgs', args);
export const buildComparePrompt = (scans, useCase = '') => call('buildComparePrompt', scans, useCase);
export const parseComparisonResponse = (raw, scans, useCase = '') => call('parseComparisonResponse', raw, scans, useCase);
export const runCompareRepos = (args) => tool('compare_repos', args);
