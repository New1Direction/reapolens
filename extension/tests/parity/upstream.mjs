// The original RepoLens the tests compare with, with one intended change made to it as well: the
// models it offers and how it asks them (models.patch; docs/FULL-PARITY.md, "Intentional
// differences"). The patch says in JavaScript what core/ says in Blood, so the two are still
// compared to the character. The checkout itself is never touched: the patch goes on a copy.
//   V3_DIR: a RepoLens checkout, by default the one pinned in docs/FULL-PARITY.md
//   MCP_ORACLE: its mcp/ folder with the npm packages installed, if they are somewhere else
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const CHECKOUT = resolve(process.env.V3_DIR ?? join(homedir(), 'code/RepoLens-upstream'));
const PATCH = fileURLToPath(new URL('models.patch', import.meta.url));
const PACKAGES = join(resolve(process.env.MCP_ORACLE ?? join(CHECKOUT, 'mcp')), 'node_modules');

function patched() {
  const commit = execFileSync('git', ['-C', CHECKOUT, 'rev-parse', 'HEAD'], { encoding: 'utf8' });
  const state = execFileSync('git', ['-C', CHECKOUT, 'status', '--porcelain'], { encoding: 'utf8' });
  if (state.split('\n').some((l) => l && !l.startsWith('??'))) throw new Error(`${CHECKOUT} has local changes`);
  const id = createHash('sha256').update([CHECKOUT, commit, PACKAGES, existsSync(PACKAGES)].join('\n')).update(readFileSync(PATCH));
  const home = join(tmpdir(), `repolens-original-${id.digest('hex').slice(0, 16)}`);
  if (existsSync(home)) return home;
  const work = mkdtempSync(join(tmpdir(), 'repolens-original-'));
  cpSync(CHECKOUT, work, { recursive: true, filter: (from) => !['.git', 'node_modules'].includes(basename(from)) });
  execFileSync('patch', ['-p1', '-s', '-d', work, '-i', PATCH]);
  if (existsSync(PACKAGES)) symlinkSync(PACKAGES, join(work, 'mcp/node_modules'));
  try {
    renameSync(work, home);
  } catch (e) {
    rmSync(work, { recursive: true, force: true });
    if (!existsSync(home)) throw e; // else another suite made it first
  }
  return home;
}

export const UPSTREAM = patched();
