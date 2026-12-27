import { call } from './core.js';
import { run } from '../rig.mjs';
export const pickModelProvider = (env = process.env) => call('pickModelProvider', env);
export const callModel = (prompt) => run('call-model', prompt, (url, init) => global.fetch(url, init));
