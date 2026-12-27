# Tilted Souls Casino & Soul Exchange

A gloriously tacky play-money casino that lives on a [Fly.io Sprite](https://fly.io/sprites). You play poker against three
regulars who remember you, while the whole room trades shares in your soul. Built for Fly.io Hack-mas 2026.

**What makes it a personal agent:** it learns how *you* make decisions under pressure, acts on it, and coaches you.

- **The regulars** (a lounge singer, a psychic and a cowboy) each keep their own memories of what they saw you do. Before
  acting, they search for the times you were in a similar spot. If you keep folding to big bets, expect big bets.
- **Your share price** follows the quality of your decisions, not your luck. Play a hand well and lose, and it still rises.
- **The scheming:** the regulars secretly own shares in you or bet on your crash, and play you accordingly. They spread
  rumours, make deals and pass on stories that get better in the telling. Read the clues and accuse the right one.
- **Fingers McGraw** takes side bets on you, from you.
- **Sal Commission**, your broker, finds your leaks (panicking, hoping, overcooking, timidity, tilt), shows the exact
  moments, and says what the same habit looks like in a market.
- **After hours:** come back later and they have traded and gossiped, and Sal has a briefing.

## Connectors

| Sprites connector | What it does here | Without it |
| --- | --- | --- |
| Pinecone | Holds every regular's memories. Each poker spot is a 16-number vector, so "when were they last in a spot like this?" is a nearest-neighbour search, filtered by visitor and by regular. | A local list on the Sprite |
| Google Gemini (or Anthropic, or OpenRouter) | Once a hand, one regular thinks about its memories and decides what it believes, whether to buy or sell you, what to whisper and how to heckle you. | Plain rules |

The code finds connectors through the Sprites gateway, so no key is ever on the Sprite or in this repo.

## Playing fair

- The deck stays on the server. Each regular is handed only its own cards and what the table can see (`viewFor` in
  `src/table.js`), and a test checks that nothing else reaches the browser.
- A regular remembers only hands it was still in, and learns whether you were bluffing only if the cards were turned over.
- The auditor grades you using only what you could see, and its verdict waits until the hand is over, so the price never
  gives your cards away.
- Whatever an AI model returns is checked and limited before it touches the market.
- The odds are quick estimates, good enough to learn from and not a solver.

## Run it

Needs Node 20 or later. There is nothing to install.

```bash
npm start        # http://localhost:8080
npm test
npm run preview  # one self-contained page in dist/, with stand-ins
```

## Put it on a Sprite

1. Create a Sprite, open a console in it, and clone this repo.
2. In the Fly.io dashboard, under Sprites > Connectors, add Pinecone and Google Gemini and give this Sprite access.
3. In the repo folder on the Sprite, run:
   ```bash
   sprite-env service register http --port 8080 --protocol http -- npm --prefix "$PWD" start
   ```
4. Set a spend limit on the Sprite's page in the dashboard, then make its URL public.

Optional settings: `MODEL` (model name), `MODEL_DAILY` (AI calls a day across all visitors, 200 by default),
`PER_MINUTE` (requests per visitor), `PINECONE_INDEX`, `DATA_DIR`.

## Licence

MIT. Play money only.
