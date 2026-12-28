# Dalal Wasteland

A trading team for Indian shares, run by AI agents and answerable to you.

Before NSE opens, the specialists study real data and report to a lead trader. The lead trader questions them, asks for more, and puts forward at most three trades. A risk manager argues against each one. You approve, reject or guide, and place any order yourself. The team learns from your real results and your words.

| Agent | Job | Data |
| --- | --- | --- |
| Sarpanch Zero | Lead trader. Decides what to ask, what to propose and what to drop | Everyone's reports |
| Radiation Rani | Market and sectors | NSE end-of-day data |
| Dr. Fallout | Research. Invents ideas, then tries to disprove them on past prices | Up to 5 years of NSE daily prices, 50 large companies |
| Radio Static | News, with a link for every item | Web search |
| Bunker Aunty | Argues against each trade. Can shrink or refuse it, never enlarge it | The plan, the test, the news, what you hold |
| Munim-9000 | Writes lessons, each tied to the trade or guidance it came from | Your real trades and your guidance |

An options agent and an intraday agent are planned. They don't report until they have real data.

## What the agents decide, and what they can't

An AI model chooses every question, test and proposal. If it can't be reached, there is no meeting and nothing is filled in for it.

Code does the rest: prices, tests, position size, worst loss, reward to risk, and the limits. No trade without a test. No news without a link the search returned. No lesson without its source.

A test buys at the next open, leaves at the stop, target or time limit, pays Indian delivery charges and slippage, and always takes the harsher reading. It compares each trade with buying any of the same shares in the same month, checks both halves of the period, and raises the bar with every extra test that day.

Known weakness: the 50 companies are today's large ones, so past results look somewhat better than they were.

## Run it

Needs Node 20 and a signed-in Claude Code.

```
npm test
npm run meeting   # real prices, real news, real model
npm run page      # builds the page where you decide
```

Nothing here can place an order. NSE offers its free data for information and learning, so this desk keeps no pretend account, and prices are never committed. Trading can lose you real money.

## Long memory

On a Sprite with the Pinecone connector (or elsewhere with `PINECONE_API_KEY`), the team keeps what it tested, proposed, refused and learned in a Pinecone index and searches it by meaning before testing an idea again. Only words go there: no prices and nothing about the owner's account. `node scripts/check-memory.js` checks it for real. If the memory can't be reached, the meeting says so.

## A longer price history

Set `PRICE_LIBRARY` to a folder with your own `own.json` and `own.bin` (the layout is described in `src/library.js`) to test ideas on more shares and years. That data never belongs in this repository.

## On a Sprite

Run `npm ci` once, then `npm start` serves the desk on port 8080. Keep the Sprite's address private: it shows NSE prices and your trades, and Sprites signs you in before anything reaches it.

It uses these Sprites connectors, so no key is ever on the Sprite:

- **Claude** (linked billing) or **Anthropic** (a key) is the agents' mind (Claude Opus 5.6). Every call is priced, and the desk stops at `DAY_LIMIT_USD` (5 by default) a day and 45 calls a meeting. Without it, a **Gemini** connector can stand in.
- **Exa** or **Tavily** is the news search. Without it the news report says it can't search, and no share can be proposed.
- **Pinecone** is the long memory.

A Sprite automation can run `node scripts/morning.js` before the market opens. It wakes the Sprite, holds the meeting and lets it sleep again.
