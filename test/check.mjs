// Small rules that keep the repo safe: valid syntax, no secrets, no packages, no texts in the public log.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard']).toString().trim().split('\n').filter(f => fs.existsSync(f)), bad = [];
for (const f of files) {
  if (/\.m?js$/.test(f)) try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); } catch (e) { bad.push(`${f}: ${e.stderr}`); }
  if (/\.(woff2|png|jpg|webp)$/.test(f)) continue;
  const s = fs.readFileSync(f, 'utf8');
  if (/EAA[A-Za-z0-9]{40,}|github_pat_[A-Za-z0-9_]{40,}|gh[pousr]_[A-Za-z0-9]{30,}|GOCSPX-[\w-]{20,}|AIza[\w-]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY/.test(s)) bad.push(`${f}: this looks like a real key`);
  if (f.startsWith('site/') && /\.innerHTML|insertAdjacentHTML|document\.write/.test(s)) bad.push(`${f}: put text on the page with h(), not as HTML`);
}
const p = JSON.parse(fs.readFileSync('package.json')); if (p.dependencies || p.devDependencies) bad.push('package.json: this project has no packages on purpose; every package could read the tokens');
if (bad.length) { console.error(bad.join('\n')); process.exit(1); } console.log(`${files.length} files checked.`);
