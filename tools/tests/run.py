"""Run the checks: python3 tools/tests/run.py [-j N] [names...]
No names runs them all (screens only when asked); `quick` is layout + smoke. UPDATE_LAYOUT=1 saves a new layout baseline.

-j N runs N checks side by side, each in a process of its own with its own ports and build folder (default 2: this
computer has 2 cores; -j 1 runs them one after another in this process, as before). The longest ones (by the last
run's times, kept in build/times.json) start first. Jobs and walking run CHECK_SPEED times quicker (lib.py, default 4).
Only one run.py at a time: the workers' ports are fixed.

First time: cd tools/tests && npm install   (also needs Python Playwright and Chrome)."""
import asyncio, json, os, subprocess, sys, threading, time, traceback

HERE = os.path.dirname(os.path.abspath(__file__))
args = sys.argv[1:]
jobs = 2
if args and args[0].startswith('-j'):
    jobs = int(args[0][2:] or args[1]); args = args[1 if args[0][2:] else 2:]
if os.environ.get('CHECK_ONE'): jobs = 1  # (a worker: run what it's given here)

from checks import CHECKS, GROUPS  # noqa: E402

names = [n for a in (args or [k for k in CHECKS if k != 'screens']) for n in GROUPS.get(a, [a])]
failed = []
T0 = time.time()

if jobs <= 1 or len(names) <= 1:
    for n in names:
        print(f'{n}: {CHECKS[n].__doc__}')
        t = time.time()
        try:
            asyncio.run(CHECKS[n]())
        except Exception as e:
            failed.append(n)
            if not isinstance(e, AssertionError): traceback.print_exc()
        print(f'  ({time.time() - t:.0f} s)')
else:
    TIMES = os.path.join(HERE, 'build', 'times.json')
    try: times = json.load(open(TIMES))
    except Exception: times = {}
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
                if r.returncode: failed.append(n)
                print(out, flush=True)

    threads = [threading.Thread(target=worker, args=(k,)) for k in range(jobs)]
    for th in threads: th.start()
    for th in threads: th.join()
    os.makedirs(os.path.dirname(TIMES), exist_ok=True)
    json.dump(times, open(TIMES, 'w'), indent=0, sort_keys=True)

if len(names) > 1: print(f'\n{len(names)} checks in {(time.time() - T0) / 60:.1f} min')
print('\nAll passed' if not failed else f'\nFailed: {", ".join(failed)}')
sys.exit(1 if failed else 0)
