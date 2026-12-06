"""The checks in GitHub's free cloud (.github/workflows/checks.yml): python3 tools/tests/ci.py [commit]

Waits for that commit's checks (the one checked out here by default), then says how each share did, with why for each
failure. GitHub's Actions pages can't be read from Claude's computer, but a commit's check runs and their notes can:
run.py prints each failure as a note (::error) in the cloud. To check something before it goes to main, push it to a
checks/... branch (git push origin HEAD:checks/name), run this, then delete the branch (git push origin :checks/name)."""
import json, subprocess, sys, time
from datetime import datetime

REPO = 'lukeogston97-hash/pocket-life'
sha = sys.argv[1] if len(sys.argv) > 1 else subprocess.run(['git', 'rev-parse', 'HEAD'], capture_output=True, text=True, check=True).stdout.strip()


def api(path):
    return json.loads(subprocess.run(['gh', 'api', path], capture_output=True, text=True, check=True).stdout)


def ours(runs):
    return [r for r in runs if r['name'] == 'lint' or r['name'].startswith('checks ')]


t0 = time.time(); said = ''
while True:
    runs = ours(api(f'repos/{REPO}/commits/{sha}/check-runs?per_page=100')['check_runs'])
    done = [r for r in runs if r['status'] == 'completed']
    if runs and len(done) == len(runs) and len(runs) >= 13: break
    now = f'{len(done)} of {len(runs) or 13} done'
    if now != said: print(f'{now} ({(time.time() - t0) / 60:.0f} min)', flush=True); said = now
    if time.time() - t0 > 40 * 60: print('Still not done after 40 minutes.'); sys.exit(2)
    time.sleep(20)

took = lambda r: (datetime.fromisoformat(r['completed_at'].replace('Z', '+00:00')) - datetime.fromisoformat(r['started_at'].replace('Z', '+00:00'))).total_seconds() / 60
# A run never shows as failed (so GitHub sends no emails): each failure is a note, and each machine notes when it finished.
bad = []
for r in sorted(runs, key=lambda r: (len(r['name']), r['name'])):
    notes = api(f"repos/{REPO}/check-runs/{r['id']}/annotations") if r['conclusion'] == 'success' else []
    fails = [a for a in notes if a.get('annotation_level') == 'failure' and (a.get('title') or '').startswith(('Check ', 'Lint failed'))]
    done = r['name'] == 'lint' or any((a.get('title') or '') == 'Checks finished' for a in notes)
    ok = r['conclusion'] == 'success' and done and not fails
    if not ok: bad.append(r['name'])
    print(f"{r['name']}: {'ok' if ok else 'FAILED' if fails else 'did not finish' if r['conclusion'] == 'success' else r['conclusion']} ({took(r):.1f} min)")
    for a in fails: print(f"   {a.get('title')}: {a.get('message', '')[:400]}")
start = min(datetime.fromisoformat(r['started_at'].replace('Z', '+00:00')) for r in runs)
end = max(datetime.fromisoformat(r['completed_at'].replace('Z', '+00:00')) for r in runs)
print(f"\n{'All passed' if not bad else 'Failed: ' + ', '.join(bad)} in {(end - start).total_seconds() / 60:.1f} min")
sys.exit(1 if bad else 0)
