# Dalal Wasteland

Sarpanch Zero is an AI agent that runs a trading team after the end of the world. Every day the team studies real cryptocurrency prices and real news, argues about them, and puts forward at most three coins to buy, or none. A human owner approves, rejects or guides. The team then follows every call on real closing prices and learns from how it went.

**This is not financial advice.** Nothing here can place an order, and it has no exchange account.

| Agent | Job |
| --- | --- |
| Sarpanch Zero | Leads. Decides what to ask, what to propose and what to drop |
| Radiation Rani | The whole market |
| Dr. Fallout | Invents rules, then tries to disprove them on past prices |
| Radio Static | News, with a link for every item |
| Bunker Aunty | Argues against each plan. Can shrink or refuse it, never enlarge it |
| Munim-9000 | Writes lessons, each tied to the result or guidance it came from |

## What the agents decide, and what they can't

An AI model chooses every question, test and proposal. If it can't be reached, there is no meeting and nothing is filled in for it.

Code does the rest: prices, tests, size, worst loss, reward to risk, and the limits in `src/plan.js`. No plan without a test. No news without a link the search returned. No odds far above what the rule achieved. No lesson without its source.

## How a rule is tested

- Daily closing prices since 2017, on each day's 40 most traded coins as they were on that day, so coins that later collapsed are included.
- Stablecoins, wrapped coins and copies of other coins are left out.
- A trade ends at the first close past its stop or target, however far past, or at its time limit. Both sides pay a 0.4% fee and 0.1% slippage.
- The result is compared with buying any of the same coins on the same day. Both halves of the period have to hold up, and every extra test that day raises the bar.

Known weakness: stops are checked once a day, so a real order could have ended a trade earlier or at a different price.

## Prices

[Coin Metrics](https://coinmetrics.io) community data, used under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/): shown with credit, for non-commercial use. Averages, tests and plans are worked out here from those prices. The data is downloaded when the desk runs and is not part of this repository or its MIT licence.

## Run it

Needs Node 20.

```
npm ci
npm test
npm run meeting   # real prices, news and model, through a signed-in Claude Code
npm start         # the page, on port 8080
```

Anyone who can open the page can read the meeting, the results and the lessons, and test a rule of their own. That uses no AI and is limited per day. Only the owner can answer a plan, give guidance or start a meeting, using the code in `data/owner-code` (or `OWNER_CODE`). The owner's guidance, and lessons drawn from it, are never sent to visitors.

## On a Fly.io Sprite

These Sprites connectors are used, so no key is ever on the Sprite:

- **Gemini**, or **Anthropic**, is the agents' mind. Calls per meeting are capped, and priced calls stop at `DAY_LIMIT_USD` a day.
- **Tavily** or **Exa** is the news search. Without it the news report says it can't search, and no coin can be proposed.
- **Pinecone** is the long memory: what the team tested, proposed, refused and learned, searched by meaning before an idea is tested again. Only words go there. `node scripts/check-memory.js` checks it for real.

A Sprite automation runs `node scripts/morning.js` once a day. It wakes the Sprite, holds the meeting and lets it sleep again.
