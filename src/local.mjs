// Things that live only on this computer: ~/.social-scheduler (readable by you alone) and the GitHub sign-in of the gh tool.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
export const exec = promisify(execFile);
export const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const UPSTREAM = 'Bhadresh-Malankiya/social-scheduler';
const HOME = process.env.SCHEDULER_HOME || path.join(os.homedir(), '.social-scheduler');

export function read(name, fallback) { try { return JSON.parse(fs.readFileSync(path.join(HOME, name), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return fallback; throw new Error(`${path.join(HOME, name)} can't be read. Rename it and connect again.`); } }
export function write(name, value) {
  fs.mkdirSync(HOME, { recursive: true, mode: 0o700 }); fs.chmodSync(HOME, 0o700);
  const f = path.join(HOME, name), t = `${f}.${process.pid}.tmp`;
  fs.writeFileSync(t, JSON.stringify(value, null, 2), { mode: 0o600 }); fs.renameSync(t, f);
}

export async function ghToken() {
  if (process.env.SCHEDULER_TEST_GITHUB) return 'test-token';
  try { return (await exec('gh', ['auth', 'token'])).stdout.trim(); }
  catch (e) { const x = new Error(e.code === 'ENOENT' ? 'The GitHub tool "gh" is not installed.' : 'gh is not signed in.'); x.step = e.code === 'ENOENT' ? 'install' : 'login'; throw x; }
}
// The value goes in through stdin, so it never shows up in the process list. gh encrypts it before it leaves the computer.
export function setSecret(repo, name, value) {
  return new Promise((ok, no) => {
    const p = spawn('gh', ['secret', 'set', name, '--repo', repo], { stdio: ['pipe', 'ignore', 'pipe'] }); let err = '';
    p.stderr.on('data', d => err += d); p.on('error', no); p.stdin.on('error', () => {});
    p.on('close', c => c ? no(new Error('GitHub did not save the secret: ' + err.trim().split('\n').pop())) : ok());
    p.stdin.end(value);
  });
}
export const dropSecret = (repo, name) => exec('gh', ['secret', 'delete', name, '--repo', repo]).catch(() => {});
export const git = (...a) => exec('git', ['-C', ROOT, ...a]).then(r => r.stdout.trim());
export async function myRepo() {
  if (process.env.SCHEDULER_TEST_REPO) return process.env.SCHEDULER_TEST_REPO;
  const u = await git('remote', 'get-url', 'origin').catch(() => '');
  return /github\.com[:/]([\w.-]+\/[\w.-]+?)(\.git)?$/.exec(u)?.[1] || null;
}
