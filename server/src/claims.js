// Claims (built 0.3.0, decided with Luke 23 Nov 2026): your first campfire becomes your claim when you light it,
// a circle of G.claims.radius metres round it, and stays yours only while the fire burns. Once it goes out the land is
// free and the cold fire is anyone's. One claim each. Claims can't overlap, and can't touch the free area round the
// main pond (G.claims.spawnRadius from the pond's middle). Inside someone else's claim others can only walk through:
// no building, picking things up, chopping, mining, picking or cutting, and no using, feeding or putting out the fire.
// The admin can do anything anywhere. A fire's claim is th.claim (the owner's who); burn() in placed.js ends it.
// Societies (0.1.4, reworked 0.1.5, societies.js): your claim is your society. Lighting your first fire starts both
// (th.claim 's:<id>'), its members use it as their own, and the fire going out ends both (claimLost).
// These are methods of the World (index.js adds them to it), so `this` is the world.
import { G } from './shared.js';
import { claimProblem } from './rules.js';
import { socKey } from './societies.js';

const C = { radius: 10, spawnRadius: 16, placeable: 'campfire', ...(G.claims || {}) };
export const CLAIM_R = C.radius;
export const CLAIM_KIND = C.placeable; // the one kind of placed thing that can hold a claim

export const claimsMethods = {
  // every claim right now: built, lit fires with an owner
  claims() { return this.placedList().filter((th) => th.claim && this.burn(th).claim); },
  // a player's claim: their society's if they're in one (societies.js: th.claim is 's:<id>'), else their own
  claimOf(who) {
    if (!who) return null;
    const s = this.socOf(who), key = s ? socKey(s) : who;
    return this.claims().find((th) => th.claim === key) || null;
  },
  claimAt(x, z) { return this.claims().find((th) => Math.hypot(th.x - x, th.z - z) <= C.radius) || null; },
  // is this claim theirs to use: their own, or their society's
  claimIsMine(th, who) {
    if (!th || !th.claim || !who) return false;
    if (th.claim === who) return true;
    const s = this.socOf(who);
    return !!s && th.claim === socKey(s);
  },
  // is x, z inside p's own camp (theirs, or their society's)? Clearing land is only for there (0.2.9, Luke)
  inOwnCamp(p, x, z) { const c = Number.isFinite(x) && Number.isFinite(z) ? this.claimAt(x, z) : null; return !!c && this.claimIsMine(c, p.who); },
  // someone else's claim at x, z, or null if p may act there (their own or their society's claim, nobody's land, or the admin)
  notYours(p, x, z, admin) {
    if (admin || !Number.isFinite(x) || !Number.isFinite(z)) return null;
    const c = this.claimAt(x, z);
    return c && !this.claimIsMine(c, p.who) ? c : null;
  },
  ownerName(th) {
    const s = this.socOfClaim(th.claim);
    if (s) return s.name;
    if (String(th.claim).startsWith('s:')) return 'A camp';
    const o = this.persons.get(th.claim); return o ? o.name : 'Someone';
  },
  // a few words for whoever a claim belongs to: the player, or every member of the society playing right now
  tellClaim(key, text) { const s = this.socOfClaim(key); if (s) this.socNote(s, text); else this.tell(key, { t: 'claimNote', text }); },
  // the answer when someone tries something inside another person's claim
  claimNo(c) { return `This belongs to ${this.ownerName(c)}`; }, // (players call a claim a camp: docs/design/wording.md)
  // a claim's fire went out (burn in placed.js): the land is free, the cold fire is anyone's, and its society ends with it
  claimLost(th) {
    const key = th.claim;
    th.claim = null; th.by = null;
    this.save();
    this.socFireOut(key); // (societies.js)
  },
  // lighting a fire: it becomes the lighter's claim if they have none and it fits here. Says what happened.
  // why this fire can't be p's claim (null if it can): they have one, or it's too close to the pond or someone else's claim
  claimFit(th, p) {
    return claimProblem(th.x, th.z, { radius: C.radius, spawnRadius: C.spawnRadius, pond: G.pond || { x: 0, z: 0 }, hasClaim: !!this.claimOf(p.who),
      claims: this.claims().filter((o) => o.id !== th.id).map((o) => ({ x: o.x, z: o.z, name: this.ownerName(o) })) }); // rules.js, the same as in the game
  },
  // Lighting your first fire starts your society, which holds the land round it (Luke, 24 Nov 2026: "lighting starts
  // society"). Already in one (yours or someone else's): it's just a fire.
  tryClaim(th, p) {
    if (th.kind !== C.placeable || th.claim) return '';
    const s = this.socOf(p.who);
    if (s) return s.leader === p.who ? 'Fire lit. You already have a camp, so this one is just a fire.' : `Fire lit. You're in ${s.name}, so this one is just a fire.`;
    const no = this.claimFit(th, p);
    if (no) return no.why === 'has' ? 'Fire lit. You already have a camp, so this one is just a fire.' : no.why === 'pond' ? "Fire lit, but it's too close to the pond to start your camp" : `Fire lit, but it's too close to ${no.name} to start your own`;
    this.socNew(p, th); // (societies.js: named "<name>'s camp", theirs to lead)
    return 'Fire lit. This is your camp while it burns. Tap people nearby to invite them.';
  },
};
