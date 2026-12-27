#!/usr/bin/env python3
"""Ship BDN Duels: check the production build, commit everything, push to GitHub.

Vercel is connected to the GitHub repo, so a push to main redeploys https://bdn-duels.vercel.app/
on its own (about a minute later).

Usage:
  python3 tools/ship.py "What changed"          # build check + commit + push
  python3 tools/ship.py "What changed" --offline  # also rebuild BDN-Duels-offline.html
  python3 tools/ship.py --dry-run                 # build check + show what would be committed
"""
import os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def run(cmd, check=True, quiet=False):
    print('$', ' '.join(cmd))
    r = subprocess.run(cmd, cwd=ROOT, text=True, capture_output=quiet)
    if check and r.returncode != 0:
        if quiet: print(r.stdout, r.stderr)
        sys.exit(f'stopped: {cmd[0]} failed (exit {r.returncode})')
    return r


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    flags = {a for a in sys.argv[1:] if a.startswith('--')}
    dry = '--dry-run' in flags
    if not args and not dry:
        sys.exit(__doc__)
    # only main ships: any other branch (e.g. the local-only private-skins branch) must never reach GitHub, because
    # Vercel also builds a public preview for every branch it receives
    here = run(['git', 'rev-parse', '--abbrev-ref', 'HEAD'], quiet=True).stdout.strip()
    if here != 'main':
        sys.exit(f'stopped: on branch "{here}". Only main ships; switch with: git switch main')

    # 1) the site must build, or Vercel would fail too
    run(['npx', 'vite', 'build'], quiet=True)
    print('build ok')
    if '--offline' in flags:
        run([sys.executable, 'tools/build_offline.py'])

    # 2) commit whatever changed (.gitignore keeps generated and local-only files out)
    run(['git', 'add', '-A'])
    staged = run(['git', 'diff', '--cached', '--stat'], quiet=True).stdout.strip()
    if not staged:
        print('nothing to commit'); return
    print(staged)
    if dry:
        run(['git', 'reset', '-q']); print('dry run: nothing committed'); return
    run(['git', 'commit', '-q', '-m', args[0]])

    # 3) push; Vercel picks it up from GitHub
    branch = run(['git', 'rev-parse', '--abbrev-ref', 'HEAD'], quiet=True).stdout.strip()
    run(['git', 'push', 'origin', branch])
    print(f'pushed {branch}. Vercel redeploys https://bdn-duels.vercel.app/ in about a minute.')


if __name__ == '__main__':
    main()
