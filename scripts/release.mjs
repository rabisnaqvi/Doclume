#!/usr/bin/env node
/**
 * Interactive release: preflight checks, choose patch|minor|major (or exact
 * semver), bump all manifests + CHANGELOG via bump-version.mjs, commit
 * `chore: release version X`, tag `vX`, push main + tag, create GitHub release
 * with the new CHANGELOG section as notes. Deploy/publish stay manual and are
 * printed at the end.
 *
 * Usage:
 *   node scripts/release.mjs [patch|minor|major|x.y.z] [--dry-run] [--yes]
 *   node scripts/release.mjs --dry-run   (prompts for kind, prints plan only)
 *
 * Without a TTY a kind argument is required. Add --yes to skip the confirm
 * prompt in scripted runs. --dry-run writes nothing and never pushes.
 */
import { execFileSync } from 'child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join, resolve } from 'path';
import { createInterface } from 'readline';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const KINDS = ['patch', 'minor', 'major'];
const MANIFESTS = [
  'package.json',
  'packages/core/package.json',
  'packages/web/package.json',
  'packages/vscode/package.json',
  'CHANGELOG.md',
];

function usage() {
  console.error('Usage: node scripts/release.mjs [patch|minor|major|x.y.z] [--dry-run] [--yes]');
  process.exit(2);
}

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const yes = args.includes('--yes');
const positional = args.filter((a) => !a.startsWith('--'));
if (positional.length > 1 || positional.some((a) => !KINDS.includes(a) && !/^\d+\.\d+\.\d+$/.test(a))) usage();
const kindArg = positional[0];

const gitOut = (cmdArgs) => execFileSync('git', cmdArgs, { cwd: root, encoding: 'utf-8' }).trim();
const run = (cmd, cmdArgs) => execFileSync(cmd, cmdArgs, { cwd: root, stdio: 'inherit' });

/** Readline prompt; rejects on EOF so piped/closed stdin fails loudly. */
function makePrompt() {
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  let closed = false;
  rl.on('close', () => { closed = true; });
  const ask = (question) => new Promise((resolvePromise, reject) => {
    if (closed) return reject(new Error('stdin closed before a release kind was given'));
    rl.question(question, (answer) => {
      if (closed) reject(new Error('stdin closed before a release kind was given'));
      else resolvePromise(answer.trim());
    });
  });
  return { ask, close: () => rl.close() };
}

async function chooseKind(prompt) {
  for (;;) {
    const answer = (await prompt.ask('Release kind [patch/minor/major] (patch): ')).toLowerCase();
    if (answer === '') return 'patch';
    if (KINDS.includes(answer) || /^\d+\.\d+\.\d+$/.test(answer)) return answer;
    console.error(`  unknown kind "${answer}" — enter patch, minor, major, or an exact x.y.z`);
  }
}

function currentVersion() {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf-8'));
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(pkg.version ?? '');
  if (!m) throw new Error(`root package.json has unexpected version "${pkg.version}"`);
  return { str: pkg.version, major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]) };
}

function nextVersion(current, kind) {
  if (/^\d+\.\d+\.\d+$/.test(kind)) return kind;
  if (kind === 'major') return `${current.major + 1}.0.0`;
  if (kind === 'minor') return `${current.major}.${current.minor + 1}.0`;
  return `${current.major}.${current.minor}.${current.patch + 1}`;
}

/** Blockers stop a real run; in dry-run they are reported but the plan still prints. */
function preflight(next, { fetchRemote }) {
  const blockers = [];
  const warnings = [];

  const dirty = gitOut(['status', '--porcelain']);
  if (dirty) {
    blockers.push(`working tree is dirty (${dirty.split('\n').length} entr${dirty.includes('\n') ? 'ies' : 'y'}), first: ${dirty.split('\n')[0]}`);
  }

  const branch = gitOut(['branch', '--show-current']);
  if (branch !== 'main') blockers.push(`not on main (current branch: "${branch || '(detached)' }")`);

  if (fetchRemote) run('git', ['fetch', 'origin', 'main']);
  try {
    if (gitOut(['rev-parse', 'HEAD']) !== gitOut(['rev-parse', 'origin/main'])) {
      blockers.push('HEAD differs from origin/main (fetch/pull or push first)');
    }
  } catch {
    warnings.push('no origin/main ref to compare against');
  }

  const tag = `v${next}`;
  if (gitOut(['tag', '-l', tag])) blockers.push(`tag ${tag} already exists locally`);
  if (fetchRemote && gitOut(['ls-remote', '--tags', 'origin', tag])) {
    blockers.push(`tag ${tag} already exists on origin`);
  }

  const changelog = readFileSync(join(root, 'CHANGELOG.md'), 'utf-8');
  const unreleased = /^## \[Unreleased\]\s*$([\s\S]*?)(?=^## \[)/m.exec(changelog)?.[1]?.trim() ?? '';
  if (!unreleased) warnings.push('[Unreleased] section is empty — release notes will be blank');

  return { blockers, warnings };
}

/** Extract the `## [x.y.z] - date` section body from CHANGELOG.md as release notes. */
function releaseNotes(version) {
  const lines = readFileSync(join(root, 'CHANGELOG.md'), 'utf-8').split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## [${version}]`));
  if (start === -1) throw new Error(`CHANGELOG.md has no section for [${version}]`);
  const body = [];
  for (let i = start + 1; i < lines.length; i++) {
    if (/^## \[/.test(lines[i])) break;
    body.push(lines[i]);
  }
  return body.join('\n').trim();
}

async function main() {
  const prompt = process.stdin.isTTY || !kindArg ? makePrompt() : null;
  if (!kindArg && !dryRun && !process.stdin.isTTY) {
    prompt?.close();
    console.error('error: no TTY — pass a kind argument: node scripts/release.mjs patch');
    process.exit(2);
  }

  const kind = kindArg ?? (await chooseKind(prompt));
  const current = currentVersion();
  const next = nextVersion(current, kind);
  const tag = `v${next}`;
  if (next === current.str) {
    console.error(`error: already at version ${next}`);
    prompt?.close();
    process.exit(1);
  }

  const { blockers, warnings } = preflight(next, { fetchRemote: !dryRun });
  for (const w of warnings) console.error(`warning: ${w}`);
  for (const b of blockers) console.error(`${dryRun ? 'would block' : 'BLOCKING'}: ${b}`);

  console.log(`\nRelease plan: ${current.str} → ${next} (tag ${tag})`);
  console.log('  1. node scripts/bump-version.mjs ' + kind);
  console.log(`  2. git commit "chore: release version ${next}"`);
  console.log(`  3. git tag ${tag}`);
  console.log('  4. git push origin main ' + tag);
  console.log(`  5. gh release create ${tag} (notes from CHANGELOG [${next}])`);

  if (dryRun) {
    console.log('\nDry-run: nothing was written, committed, tagged, or pushed.');
    prompt?.close();
    return;
  }
  if (blockers.length) {
    console.error(`\nAborting: ${blockers.length} preflight blocker(s).`);
    prompt?.close();
    process.exit(1);
  }

  if (!yes) {
    if (!process.stdin.isTTY) {
      console.error('error: not a TTY — pass --yes to confirm non-interactively');
      prompt?.close();
      process.exit(2);
    }
    const answer = (await prompt.ask(`\nBump to ${next}, tag ${tag}, push and create GitHub release? [y/N] `)).toLowerCase();
    prompt.close();
    if (answer !== 'y' && answer !== 'yes') {
      console.log('Aborted; nothing changed.');
      return;
    }
  } else {
    prompt?.close();
  }

  run(process.execPath, [join(root, 'scripts', 'bump-version.mjs'), kind]);
  run('git', ['add', ...MANIFESTS]);
  run('git', ['commit', '-m', `chore: release version ${next}`]);
  run('git', ['tag', tag]);
  run('git', ['push', 'origin', 'main', tag]);

  const notesFile = join(mkdtempSync(join(tmpdir(), 'doclume-release-')), 'notes.md');
  writeFileSync(notesFile, releaseNotes(next) + '\n', 'utf-8');
  try {
    run('gh', ['release', 'create', tag, '--title', next, '--notes-file', notesFile]);
  } catch {
    console.error(`\nTag ${tag} pushed, but GitHub release creation failed. Resume with:`);
    console.error(`  gh release create ${tag} --title ${next} --notes-file ${notesFile}`);
    process.exit(1);
  }

  console.log(`\nReleased ${next} (${tag}). Remaining manual steps:`);
  console.log('  pnpm deploy:worker   # web app + /api/feedback endpoint');
  console.log('  pnpm publish:ext     # VS Code Marketplace + Open VSX');
}

main().catch((err) => {
  console.error(`release: ${err.message}`);
  process.exit(1);
});
