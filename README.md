# Tilted Souls

The AIs won. One company is left, Totally Fine AI, and it runs the last casino on Earth. Nobody works any more. You build **one
agent**, teach it to hustle, and send it in with your Lobsterlings. Gloriously tacky, play money only, and it lives on a
[Fly.io Sprite](https://fly.io/sprites). Built for Fly.io Hack-mas 2026.

## What the agent does

**Create it** (name, face, buy-in), **teach it**, and **leave**. It works while you are away, then reports back, and you teach it
again. It decides for itself where your money goes, how much to risk and when to stop:

- **Poker** in your seat, against three House bots.
- **Stocks:** the souls of those bots. They follow how each one does at the table, slowly.
- **Crypto:** Toasterium rises when pots are big, Tinned Beans rise when the House prints money, and Prawnzi is a pump that ends.
- **Side bets** with Fingers McGraw, who overreacts to the last few hands.

The House takes 4% of poker pots, 1% of every trade and about 5% of the odds, so doing nothing is sometimes the best move.

**It is a loop, not a script.** Between hands the agent sees its goal, your lessons, its money, its memories and the results of
its last steps, and picks one of 15 tools (`src/sal.js`): play, trade, bet, sit out, study a rival, test a plan, change the plan,
offer or break a truce, review its own mistakes, write itself a note, leave. A failed step comes back to it as an error it can
react to. You can watch every step with its reason, and take your seat back in the middle of a hand.

**Teaching is your job.** Choose what it may touch, its temperament and the most it may lose. Write lessons in your own words. Mark
things it did with "more of that" or "never again". Limits and clear rules are enforced in code, whatever the model says.

**It learns.** It remembers how each bot reacts to bets, what its own changes of plan earned, your habits when you play a hand
yourself, and the notes it leaves for the next shift.

## The game theory, honestly

- **A balanced plan.** `npm run train` solves a simplified two-player version of the game approximately, by self-play (Monte Carlo
  counterfactual regret minimization). In that simplified game, an attacker trained only to beat the plan won 5 chips per 100
  hands, give or take 63, so nothing we could measure. The real table has four players and more bet sizes. There the plan is a
  sensible start, not a perfect answer, and it does not guarantee a profit.
- **Leaving it on purpose.** A bluff breaks even when they fold often enough: bet / (pot + bet). When memory shows a bot folding more
  than that, or calling or bluffing too much, the agent tests a lean in practice hands, sees what it earns and what it would cost
  if the bot adapted, and goes back to balanced when the habit disappears.
- **Sizing.** Stakes on side bets are half of what the Kelly formula suggests, because the odds are only estimates.
- **Deals are a repeated game.** Ron forgives (tit for tat), Fortuna repeats what worked (win-stay, lose-shift), and Tex never
  forgives (grim trigger) and cheats when there is no tomorrow. They remember.

## Connectors

| Sprites connector | What it does here | Without it |
| --- | --- | --- |
| Pinecone | The long-term memory of your agent and of every House bot. Each poker spot is a 16-number vector, so "what did Tex do in spots like this?" is a nearest-neighbour search. | A local list on the Sprite |
| Google Gemini (or Anthropic, or OpenRouter) | Your agent's mind: it picks each step between hands and settles up to 4 big poker decisions a shift. Also one House bot's scheming after each hand you play yourself. | Plain rules, and the page says so |

The code finds connectors through the Sprites gateway, so no key is ever on the Sprite or in this repo.

## Playing fair

- The deck stays on the server. Every bot, and your agent, is handed only its own cards and what the table can see (`viewFor`).
- What your agent does is never counted as your play, and the bots keep a separate file on it.
- The loss limit counts everything at stake, and it only takes to the table what it is allowed to lose.
- Whatever an AI model returns is checked before it touches anything. If the model fails or the daily allowance runs out, plain rules
  take over and the report says so.

## Run it

Needs Node 20 or later. There is nothing to install.

```bash
npm start        # http://localhost:8080
npm test
npm run preview  # one self-contained page in dist/, with stand-ins
npm run train    # works out the poker strategy again, about 5 minutes with SECONDS=150
```

## Put it on a Sprite

1. Create a Sprite, open a console in it, and clone this repo.
2. In the Fly.io dashboard, under Sprites > Connectors, add Pinecone and Google Gemini and give this Sprite access.
3. In the repo folder on the Sprite, run:
   ```bash
   sprite-env service register http --port 8080 --protocol http -- npm --prefix "$PWD" start
   ```
4. So your agent works at night while the Sprite sleeps, add an automation (Sprites > Automations, or from your computer):
   ```bash
   fly sprites automations create -o YOUR_ORG SPRITE night-shift --cron '30 2 * * *' --timezone Asia/Kolkata -- npm --prefix /path/to/tiltedsouls run night
   ```
5. Set a spend limit on the Sprite's page in the dashboard, then make its URL public.

Optional settings: `MODEL` (model name), `MODEL_DAILY` (AI calls a day across all visitors, 200 by default),
`PER_MINUTE` (requests per visitor), `AWAY_MINUTES` (how long you
are gone before your agent goes to work, 10 by default), `PINECONE_INDEX`, `DATA_DIR`.

## Licence

MIT. Play money only. The coins, stocks and prices are invented: no blockchain, no token, no real market.
