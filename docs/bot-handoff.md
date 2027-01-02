# Bot handoff (2027-01-02)

For whoever takes the bots further (Claude Opus, GPT Astra, Gemini Neon). Branch `real-scale-and-gunplay`, nearly everything in `public/shared/bot.js`.

## State

| Commit subject | What | Evidence |
|---|---|---|
| Pistol-round kits | T: Glock / P250 and grenades, few Dual Berettas. CT: Kevlar or USP-S and grenades, one Dual Berettas man anchors B (not on Inferno) | measured, below |
| Bots buy again around a gun a human dropped | `regearCheck` / `regear` | 27 scripted drops |
| CT buys the Five-SeveN on eco / force | `wantFive` | **doubtful**: CT won 26 of 114 ecos against a full buy, 47 of 125 before; one run only |
| CT fire no longer shuts a teammate's way back | `backCut`, `fireCuts`, flag `fireBack` | Inferno stand-in: 44 such fires before, 1 after (172 rounds) |
| Ts stay out of their own C4 blast | `blastState`, `wayOut`, `escSpot`, `postLoot` | last CT dead late, Inferno: 47 of 60 Ts died before, 0 of 60 after |

CT wins in pistol rounds, Expert, bots on both sides (200 rounds per map and cell, the total has a standard error of about 2 points):

| Kits | Dust2 | Mirage | Inferno | All |
|---|---|---|---|---|
| old | 60.0% | 54.5% | 61.0% | 58.5% |
| new T only | 62.0% | 57.5% | 69.0% | 62.8% |
| new CT only | 58.5% | 58.0% | 70.5% | 62.3% |
| **both (in the code)** | 70.0% | 69.5% | 75.0% | **71.5%** |

Both lists are a deliberate choice, made knowing that T gets weaker. Do not go back to the old lists to fix the balance. Full matches with them, Expert, about 1,220 rounds each: T won 52.2% of all rounds; with the fire and C4 changes as well 55.1% (Dust2 50.0, Mirage 60.9, Inferno 54.3). The difference is within the noise.

## Open work

1. **T pistol rounds.** Make T play its new kit well. Lead to check first: the bots have a special way to fight with the Dual Berettas and the Tec-9 (`runGun`, `pistolPush`: fast fire, strafing, closing in) and none for the Glock or the P250, and T now carries more smokes and flashes than its rushes may use (`rushT`, `setupPistolMid`, `pistolNades`).
2. **Five-SeveN.** Repeat the eco measurement, then keep it, mix it with the Dual Berettas or take it out. It has no fighting style of its own either.
3. **CT utility on Inferno**: lineups judged poor by the player.
4. **Fire and a passive human at Banana.** With a stand-in who never shoots, CT won fewer rounds after the fire change (111 of 176 before, 85 of 172 after); with a shooting one there was no loss (45 and 46 of 120). Worth a look in real play.

## Decided, do not change without asking

- `stopFirst` and `freshFight` only on the sixth level (`ultra`).
- No more headshots or flicks on Hard and below; difficulty comes from reaction, trading and utility.
- Now and then a grenade hits a teammate: accepted. Only a throw that skips the check (`ffVeto`) is a bug.
- No buying scheme in which one player gives his gun to an armoured front man.

## Measuring

- Mirage and Inferno need assets that are not in git. Without them only Dust2 runs; say so in the result.
- The simulation runs in node. Pistol rounds: a new `Sim` for each round, stop at its first `round_end`.

```js
// node x.mjs --map dust2
import { Sim } from './public/shared/sim.js';
let ct = 0; const N = 200;
for (let n = 0; n < N; n++) {
  const s = new Sim({ quota: 5, difficulty: 'expert', maxRounds: 24 });
  s.fillBots(); s.startMatch();
  for (let end = null; !end;) { s.update(1 / 64); end = s.drainEvents().find(e => e.type === 'round_end'); if (end?.winner === 'CT') ct++; }
}
console.log((100 * ct / N).toFixed(1) + '% CT');
```

- Compare with the same script on the commit before, on Expert. 200 rounds are good to about +-7 points (95%), 1,200 to about +-3. Small samples have misled several times.
- Full matches: count all rounds of whole 24-round matches, 400 or more per map.
- The player's browser runs JavaScript without a JIT: path searches are costly there. Check the worst tick with `node --jitless`.
- Bots against bots do not show how a human feels it: say which of the two a claim rests on.
