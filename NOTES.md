# TIME SPLICE — build notes

Time-bending noir brawler (four parody-film levels: Tenent, Insception, Momento, Interstellah). Plan data lives outside this repo. Engine design: ARCHITECTURE.md.

## Live
https://kyrob321.github.io/time-splice/ (repo Kyrob321/time-splice; Pages serves the gh-pages branch = game/, publish with tools/deploy.sh).

## Run
`python3 tools/devserver.py 8842 game` → http://localhost:8842 (plain ES modules + three.js 0.170 from jsDelivr, no build step).

## Status
- Phase 0 (core feel) done 2 Dec 2026: noir test yard, paper-puppet projectionist, over-shoulder camera, light×3 / heavy / dodge / block / parry, auto-aim, crowd AI with attack tokens + edge arrows, checkpoints + unlimited retries, TIME tap = 1 s self-rewind, hold = slow the crowd, calm mode, 8-step guide + Help pages, touch controls.
- Tests via `window.__ts` in the browser: determinism (3 runs of a scripted 1200-tick track give the same fingerprint), rewind (state 60 ticks back restored exactly), bot clears both waves.

## Decisions I made (change any time)
- Dodge/block share a button: press while moving = dodge, press standing still = block (no tap/hold delay). Parry = block started just before a hit.
- TIME hold slows only enemies (hero keeps full speed) in the test yard.
