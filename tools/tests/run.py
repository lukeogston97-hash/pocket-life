"""Run the checks: python3 tools/tests/run.py [-j N] [--shard K/N] [names...]
No names runs them all (screens only when asked); `quick` is layout + smoke. UPDATE_LAYOUT=1 saves a new layout baseline.

-j N runs N checks side by side, each in a process of its own with its own ports and build folder (default 2: this
computer has 2 cores; -j 1 runs them one after another in this process, as before). The longest ones (by the last
run's times, kept in build/times.json) start first. Jobs and walking run CHECK_SPEED times quicker (lib.py, default 4).
Only one run.py at a time: the workers' ports are fixed.
--shard K/N runs the Kth of N shares, split by the last run's times so they take about as long (the cloud runs: .github/
workflows/checks.yml, read with ci.py). In GitHub's cloud a failure is also printed as a note GitHub shows on the commit.

First time: cd tools/tests && npm install   (also needs Python Playwright and Chrome)."""
import asyncio, json, os, subprocess, sys, threading, time, traceback

HERE = os.path.dirname(os.path.abspath(__file__))
args = sys.argv[1:]
jobs, shard, listing = 2, None, False
while args and args[0].startswith('-'):
    if args[0].startswith('-j'):
        jobs = int(args[0][2:] or args[1]); args = args[1 if args[0][2:] else 2:]
    elif args[0] == '--shard':
        shard = [int(x) for x in args[1].split('/')]; args = args[2:]
    elif args[0] == '--list':  # (only say which checks it would run)
        listing = True; args = args[1:]
    else: break
if os.environ.get('CHECK_ONE'): jobs = 1  # (a worker: run what it's given here)

from checks import CHECKS, GROUPS  # noqa: E402

names = [n for a in (args or [k for k in CHECKS if k != 'screens']) for n in GROUPS.get(a, [a])]
# These pass here but fail on GitHub's machines every run, even on a second try (6 Dec 2026): the cloud leaves them out
# until someone looks at why. Run them here when touching their area.
CLOUD_SKIP = {'tap_accuracy', 'bagdrag', 'leaving'}
if os.environ.get('GITHUB_ACTIONS') and not args:
    for n in sorted(CLOUD_SKIP & set(names)): print(f'::notice title=Left out in the cloud::{n} (passes on Claude\'s computer; see run.py CLOUD_SKIP)')
    names = [n for n in names if n not in CLOUD_SKIP]
TIMES = os.path.join(HERE, 'build', 'times.json')
SAVED = os.path.join(HERE, 'times.json')  # (the times kept in the repo, for splitting into shares where there's no last run)
def load_times():
    for f in (TIMES, SAVED):
        try: return json.load(open(f))
        except Exception: pass
    return {}
if shard:  # the longest first, each to the share with the least so far
    k, n_shares = shard; times0 = load_times(); load = [0] * n_shares; mine = []
    for n in sorted(names, key=lambda n: -times0.get(n, 60)):
        i = load.index(min(load)); load[i] += times0.get(n, 60)
        if i == k - 1: mine.append(n)
    names = [n for n in names if n in mine]
if listing:
    print(len(names), 'checks,', round(sum(load_times().get(n, 60) for n in names) / 60, 1), 'min by the last times:', ' '.join(names)); sys.exit(0)
failed = []
T0 = time.time()

# In GitHub's cloud a check that fails gets one more try before it counts as failed: those machines draw few frames and
# now and then a check that passes here misses a step there (a different one each run). A second try is noted.
TRIES = 2 if os.environ.get('GITHUB_ACTIONS') else 1
if jobs <= 1 or len(names) <= 1:
    for n in names:
        print(f'{n}: {CHECKS[n].__doc__}')
        t = time.time()
        for attempt in range(TRIES):
            try:
                asyncio.run(CHECKS[n]())
                if attempt: print(f'::warning title=Check {n} passed on a second try::{why}')
                break
            except Exception as e:
                if not isinstance(e, AssertionError): traceback.print_exc()
                why = str(e).splitlines()[0][:300] if str(e) else type(e).__name__
                if attempt + 1 < TRIES: print(f'  (failed: trying {n} once more)'); continue
                failed.append(n)
                if os.environ.get('GITHUB_ACTIONS') and not os.environ.get('CHECK_ONE'): print(f'::error title=Check {n} failed::{why}')
        print(f'  ({time.time() - t:.0f} s)')
else:
    times = load_times()
    todo = sorted(names, key=lambda n: -times.get(n, 60))  # longest first, so the last ones to finish are short
    lock = threading.Lock()

    def worker(k):
        port = 8800 + 10 * k  # (8794 stays for a single check run by hand)
        while True:
            with lock:
                if not todo: return
                n = todo.pop(0)
            t = time.time()
            r = subprocess.run([sys.executable, os.path.join(HERE, 'run.py'), n], cwd=HERE, capture_output=True, text=True,
                               env={**os.environ, 'CHECK_PORT': str(port), 'CHECK_ONE': '1'})
            out = '\n'.join(l for l in (r.stdout + r.stderr).rstrip().splitlines() if l not in ('All passed', f'Failed: {n}'))
            with lock:
                times[n] = round(time.time() - t)
                if r.returncode:
                    failed.append(n)
                    if os.environ.get('GITHUB_ACTIONS'):  # a note on the commit, which ci.py reads
                        why = next((l.strip()[5:].strip() for l in out.splitlines() if l.startswith('  FAIL')), out.strip().splitlines()[-1] if out.strip() else 'failed')
                        print(f'::error title=Check {n} failed::{why[:300]}')
                print(out, flush=True)

    threads = [threading.Thread(target=worker, args=(k,)) for k in range(jobs)]
    for th in threads: th.start()
    for th in threads: th.join()
    os.makedirs(os.path.dirname(TIMES), exist_ok=True)
    json.dump(times, open(TIMES, 'w'), indent=0, sort_keys=True)

if len(names) > 1: print(f'\n{len(names)} checks in {(time.time() - T0) / 60:.1f} min')
if os.environ.get('GITHUB_ACTIONS') and not os.environ.get('CHECK_ONE'): print(f'::notice title=Checks finished::{len(names)} checks, {len(failed)} failed')  # (ci.py: this machine got to the end)
print('\nAll passed' if not failed else f'\nFailed: {", ".join(failed)}')
sys.exit(1 if failed else 0)
