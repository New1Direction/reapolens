import { call } from './core.js';
import { tool } from '../rig.mjs';
export const buildGoalPrompt = (scan, goal, constraints = []) => call('buildGoalPrompt', scan, goal, constraints);
export const parseGoalResponse = (raw) => call('parseGoalResponse', raw);
export const runEvaluateForGoal = (args) => tool('evaluate_for_goal', args);
