"""Shared bits for the Pocket Life checks: a local copy of the server, a web server for the game and a browser.

Each check opens the test build (test/) in Chrome with ?debug (so window.__pl is there), talking to the real server
code running on this computer. Nothing touches the live world."""
import asyncio, json, os, shutil, subprocess, sys, time
from contextlib import asynccontextmanager

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
SHOTS = os.path.join(HERE, 'shots')
FONTS = os.path.join(HERE, 'node_modules', '@fontsource', 'nunito', 'files')  # the game's font, for pictures (pictures.py)
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
# Each run.py worker has its own ports and build folder (CHECK_PORT, set by run.py -j), so checks can run side by side.
HTTP_PORT = int(os.environ.get('CHECK_PORT', 8794)); WS_PORT = HTTP_PORT + 1
BUILD = os.path.join(HERE, 'build' if HTTP_PORT == 8794 else f'build-{HTTP_PORT}')
# Jobs and walking run this many times quicker in the checks (settings.checkSpeed, the same in the game and the server).
# CHECK_SPEED=1 plays them in real time; a check can set its own with data={'settings': {'checkSpeed': 1}} and world({'checkSpeed': 1}).
CHECK_SPEED = float(os.environ.get('CHECK_SPEED', 4))
TIPS = list(json.load(open(os.path.join(ROOT, 'test', 'game-data.json'), encoding='utf-8'))['tips']['words'])  # the first-steps tips (game/tips.js)
TEST_NAMES = json.load(open(os.path.join(ROOT, 'test', 'game-data.json'), encoding='utf-8'))['testNames']  # each page's ready-made name (names are one of a kind: World.page)
NOISE = ('Failed to load resource', 'GPU stall', 'WebGL', 'Automatic fallback to software')


def bundle(game_changes=None, build=None):
    """Bundle the server for running here. game_changes: dict merged into server/game.json first (e.g. {'maxPlaying': 2}).
    build: the folder (this worker's own by default; the quick server tests import from tools/tests/build)."""
    src = os.path.join(ROOT, 'server')
    build = build or BUILD
    work = os.path.join(build, 'server')
    shutil.rmtree(work, ignore_errors=True)
    shutil.copytree(src, work, ignore=shutil.ignore_patterns('node_modules', '.wrangler'))
    if game_changes:
        p = os.path.join(work, 'game.json')
        g = json.load(open(p)); g.update(game_changes); json.dump(g, open(p, 'w'))
    esb = os.path.join(HERE, 'node_modules', '.bin', 'esbuild')
    subprocess.run([esb, os.path.join(work, 'src', 'index.js'), '--bundle', '--format=esm', '--platform=node', '--log-level=warning',
                    f'--alias:cloudflare:workers={os.path.join(HERE, "stub.js")}', f'--outfile={os.path.join(build, "server.mjs")}'], check=True)


@asynccontextmanager
async def world(game_changes=None, **env):
    """A fresh world: the game on http://127.0.0.1:8794, the server on ws://127.0.0.1:8795, and a browser."""
    from playwright.async_api import async_playwright
    import socket
    for port in (HTTP_PORT, WS_PORT):  # another check still running would share (and spoil) the world
        with socket.socket() as sk:
            if sk.connect_ex(('127.0.0.1', port)) == 0: raise RuntimeError(f'port {port} is busy: is another check still running?')
    os.makedirs(SHOTS, exist_ok=True)
    bundle({'checkSpeed': CHECK_SPEED, **(game_changes or {})})
    http = subprocess.Popen([sys.executable, '-m', 'http.server', str(HTTP_PORT), '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    log = open(os.path.join(BUILD, 'server.log'), 'w')
    srv = subprocess.Popen(['node', os.path.join(HERE, 'server.mjs')], cwd=HERE, env={**os.environ, 'PORT': str(WS_PORT), 'SERVER_BUNDLE': os.path.join(BUILD, 'server.mjs'), **{k: str(v) for k, v in env.items()}}, stdout=log, stderr=subprocess.STDOUT)
    time.sleep(1.2)
    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(executable_path=CHROME, args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
            W = World(browser)
            try:
                yield W
            finally:
                await browser.close()
    finally:
        http.kill(); srv.kill()
        http.wait(); srv.wait()  # so the next check finds the ports free


class World:
    def __init__(self, browser):
        self.browser = browser
        self.errors = []
        self.named = 0  # pages opened so far: each gets its own ready-made name

    async def page(self, pid, w=390, h=844, data=None, tz='Australia/Darwin', path='test/', slow=0, three=True, ready=True, touch=None, fonts=False, sharp=1, still=False, tips=False, gfx='low'):
        """Open the game as a phone (pid is its random id). data: changes merged into game-data.json.
        tips: the first-steps tips show as they do for someone new (by default this phone has seen them all, so no pill gets in a check's way).
        For the loading screen: slow holds the game's code back that many ms, three=False means three.js never arrives,
        and ready=False returns straight away instead of waiting for the world to be drawn. touch: a touch screen (by default, any narrow one).
        For pictures (pictures.py): fonts=True draws the words in the game's real font, sharp is the screen's pixel ratio, and
        still=True asks for less motion (the menu's camera and the person on the stage hold still).
        gfx: the graphics setting (Low by default: no shadows and less detail, much less work for this computer's software
        3D; None leaves the game's own choice, for checks and pictures that judge the look)."""
        ctx = await self.browser.new_context(viewport={'width': w, 'height': h}, timezone_id=tz, has_touch=w < 600 if touch is None else touch,
                                             device_scale_factor=sharp, reduced_motion='reduce' if still else 'no-preference')
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: self.errors.append(f'{pid}: {e}'))
        pg.on('console', lambda m: self.errors.append(f'{pid}: {m.text}') if m.type == 'error' and not any(n in m.text for n in NOISE) else None)

        # three.js is kept with the game (vendor/three-*, 0.2.0): three=False stops it arriving, for the loading screen's checks.
        # A release from before 0.2.0 (the release link, path='') still fetches it from jsDelivr: that's served from here too.
        if not three: await pg.route('**/vendor/three-*/**', lambda r: r.abort())
        async def three_js(route):
            if not three: await route.abort(); return
            await route.fulfill(path=os.path.join(HERE, 'node_modules', 'three', route.request.url.split('three@0.170.0/')[1]), content_type='application/javascript', headers={'Access-Control-Allow-Origin': '*'})
        await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', three_js)
        if slow:
            async def held(route):
                await asyncio.sleep(slow / 1000); await route.continue_()
            await pg.route('**/game/*.js*', held)
        if fonts:  # the real font, from the @fontsource package (npm install), in the four weights the game uses
            css = '\n'.join(f"@font-face {{ font-family: 'Nunito'; font-weight: {n}; font-display: block; src: url(https://fonts.gstatic.com/x/nunito-latin-{n}-normal.woff2) format('woff2'); }}" for n in (500, 600, 700, 800))
            await pg.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(body=css, content_type='text/css', headers={'Access-Control-Allow-Origin': '*'}))
            await pg.route('https://fonts.gstatic.com/**', lambda r: r.fulfill(path=os.path.join(FONTS, r.request.url.rsplit('/', 1)[1]), content_type='font/woff2', headers={'Access-Control-Allow-Origin': '*'}))
        else: await pg.route('https://fonts.**', lambda r: r.abort())

        # names are one of a kind (25 Nov 2026), so each page's ready-made name differs from every other page's in this world:
        # Alex, Sam ... Robin, then Alex B, Sam B ...
        k, self.named = self.named, self.named + 1
        own_name = TEST_NAMES[k % len(TEST_NAMES)] + ('' if k < len(TEST_NAMES) else ' ' + 'BCDEFGHIJKLMNOPQRSTUVWXYZ'[k // len(TEST_NAMES) - 1])

        async def game_data(route):
            resp = await route.fetch(); d = json.loads(await resp.text())
            d['server'] = f'ws://127.0.0.1:{WS_PORT}/world'
            d['settings']['autoName'] = True  # the checks make a person with one tap (off in the real game)
            d['settings']['checkSpeed'] = CHECK_SPEED  # (jobs and walking quicker, as on the checks' server: world())
            d['testNames'] = [own_name]
            for k, v in (data or {}).items():
                if isinstance(v, dict) and isinstance(d.get(k), dict): d[k].update(v)
                else: d[k] = v
            await route.fulfill(response=resp, body=json.dumps(d))
        await pg.route('**/game-data.json', game_data)
        # keep the phone's id, and remember the socket and what's sent so checks can look
        if not tips: await pg.add_init_script("localStorage.setItem('pocket-life:tips', %s);" % json.dumps(json.dumps(TIPS)))
        if gfx: await pg.add_init_script("if (!localStorage.getItem('pocket-life:graphics')) localStorage.setItem('pocket-life:graphics', %s);" % json.dumps(gfx))
        await pg.add_init_script("localStorage.setItem('pocket-life:pid', %s); window.__sent = []; const S = WebSocket.prototype.send;"
                                 "WebSocket.prototype.send = function (d) { window.__sock = this; try { window.__sent.push(JSON.parse(d)); } catch (e) {} return S.call(this, d); };" % json.dumps(pid))
        await pg.goto(f'http://127.0.0.1:{HTTP_PORT}/{path}?debug')
        if not ready: return pg
        await pg.wait_for_function('window.__frames >= 3', timeout=180000)
        await pg.wait_for_function("!document.getElementById('boot')", timeout=30000)  # the loading screen has faded away
        await pg.wait_for_timeout(1500)
        return pg


async def join(pg):
    """From the main menu: Play, then make a person (or carry on as yours) and wait to be in the world."""
    await pg.click('#playBtn')
    await pg.wait_for_function("!document.getElementById('creator').hidden || document.getElementById('mainMenu').hidden", timeout=30000)
    await pg.wait_for_timeout(300)
    if await pg.evaluate("!document.getElementById('creator').hidden"):
        await pg.click('.start-btn')
    await pg.wait_for_function("document.getElementById('mainMenu').hidden && !document.getElementById('app').classList.contains('is-creating')", timeout=30000)
    await pg.wait_for_timeout(1000)
    await pg.evaluate("document.getElementById('hint').hidden = true")


async def idle(pg, max_s=40):
    """Wait until the person has nothing left to do."""
    await pg.wait_for_timeout(300)  # (a task just asked for may take a moment to reach the list)
    for _ in range(int(max_s * 5)):
        await pg.wait_for_timeout(200)
        if await pg.evaluate("!__pl.tasks.current && !__pl.tasks.list.length"): return True
    return False


text = lambda pg, sel: pg.evaluate(f"(document.querySelector({json.dumps(sel)}) || {{}}).textContent")
shown = lambda pg, sel: pg.evaluate(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); return !!e && !e.hidden && e.getBoundingClientRect().height > 0; }})()")


async def shot(pg, name):
    await pg.wait_for_timeout(400)
    await pg.screenshot(path=os.path.join(SHOTS, f'{name}.png'))


def expect(ok, what):
    """Record one result: prints it and raises if it failed."""
    print(('  ok   ' if ok else '  FAIL ') + what)
    if not ok: raise AssertionError(what)
