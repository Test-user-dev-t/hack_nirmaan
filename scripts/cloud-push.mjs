#!/usr/bin/env node
// Push HEAD to a GitHub branch through the REST API (cloud sessions cannot git-push).
// Usage: node cloud-push.mjs <baseRef already on GitHub> <branch> ["message"]
// Needs GIT_HUB_TOKEN; curl honours the session's HTTPS_PROXY. Never pushes to main.
// ponytail: one squashed commit per push (history of the lane is flattened); fine for lane delivery.
import { execFileSync } from 'node:child_process';
const [base, branch, message = `lane ${branch}`] = process.argv.slice(2);
if (!base || !branch || branch === 'main') throw new Error('usage: cloud-push.mjs <baseRef> <branch> [message]');
const repo = 'Test-user-dev-t/hack_nirmaan';
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 28 }).trim();
function api(method, path, body) {
  const args = ['-sS', '-X', method, '-H', `Authorization: Bearer ${process.env.GIT_HUB_TOKEN}`, '-H', 'Accept: application/vnd.github+json', '-w', '\n%{http_code}', `https://api.github.com/repos/${repo}${path}`];
  if (body) args.push('--data-binary', '@-');
  const out = execFileSync('curl', args, { input: body ? JSON.stringify(body) : undefined, encoding: 'utf8', maxBuffer: 1 << 28 });
  const i = out.lastIndexOf('\n'); const code = +out.slice(i + 1); const json = out.slice(0, i) ? JSON.parse(out.slice(0, i)) : {};
  return { code, json };
}
const baseSha = git('rev-parse', base);
const tree = git('diff', '--name-status', '--no-renames', baseSha, 'HEAD').split('\n').filter(Boolean).map((line) => {
  const [status, path] = line.split('\t');
  if (status === 'D') return { path, mode: '100644', type: 'blob', sha: null };
  const [mode] = git('ls-tree', 'HEAD', '--', path).split(' ');
  const content = execFileSync('git', ['show', `HEAD:${path}`], { maxBuffer: 1 << 28 }).toString('base64');
  const r = api('POST', '/git/blobs', { content, encoding: 'base64' });
  if (r.code !== 201) throw new Error(`blob ${path}: ${r.code} ${JSON.stringify(r.json)}`);
  return { path, mode, type: 'blob', sha: r.json.sha };
});
const t = api('POST', '/git/trees', { base_tree: git('rev-parse', `${baseSha}^{tree}`), tree });
if (t.code !== 201) throw new Error(`tree: ${t.code} ${JSON.stringify(t.json)}`);
if (t.json.sha !== git('rev-parse', 'HEAD^{tree}')) throw new Error('remote tree does not match local HEAD tree');
const c = api('POST', '/git/commits', { message, tree: t.json.sha, parents: [baseSha] });
if (c.code !== 201) throw new Error(`commit: ${c.code} ${JSON.stringify(c.json)}`);
let ref = api('PATCH', `/git/refs/heads/${branch}`, { sha: c.json.sha, force: true });
if (ref.code !== 200) ref = api('POST', '/git/refs', { ref: `refs/heads/${branch}`, sha: c.json.sha });
if (ref.code !== 200 && ref.code !== 201) throw new Error(`ref: ${ref.code} ${JSON.stringify(ref.json)}`);
console.log(`pushed ${branch} = ${c.json.sha} (${tree.length} files)`);
