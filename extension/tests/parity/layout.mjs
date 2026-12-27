// Where an extension folder keeps its modules: v3.0.0 has them at the root, later versions in src/.
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export const sources = dir => (existsSync(join(dir, 'src/background.js')) ? join(dir, 'src') : dir);
