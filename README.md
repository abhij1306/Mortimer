# Woolly Street

Five AI agents in terrible sweaters run a share-trading desk for you. They research, argue, get told no by Risk Aunty, and ask you
before they buy anything. Built for Fly.io Hack-mas 2026, to live on a [Fly.io Sprite](https://fly.io/sprites).

**It trades on paper.** There is no code here that can place a real order.

## The team

| Who | Job | What they can do |
| --- | --- | --- |
| **Bunty** | Head trader | Decides what to buy, keep and sell. Has to study a share and hear its news before he may propose it |
| **Dr. Chartwala** | Market research | Scans every share for three setups and reports the numbers |
| **Khabri** | News | Separates company filings from gossip, and bins tips that give orders |
| **Risk Aunty** | Risk manager | Sizes every trade, and can shrink or refuse it. Never enlarges one |
| **Munimji** | Reviews | Turns each finished trade into a lesson, and finds similar old trades when Bunty wants a new one |

Each evening after the market closes, Bunty works in a loop (`src/team/bunty.js`): he sees the account, picks one of eight tools,
reads the answer and picks again, for up to 16 steps. You then tap **Take it** or **Skip it**. No answer means no. Orders are
filled at the next day's open. The desk also tracks what the trades you skipped would have done.

With an AI model connected, the model does the thinking. Without one, plain rules use the same tools, and the page says so.

## Limits no AI can talk its way past

They are code in `src/risk.js`, checked on every purchase:

- No purchase without a stop, 1.5% to 10% below the price. A stop only ever goes up.
- One trade may lose about 0.5% of the account at its stop, all of them together 3%. A gap can lose more than the stop says.
- At most 6 shares, 2 per industry, 2 new ones a day, 15% of the account in one share.
- Down 2% in a day: nothing is bought. 5% below the peak: half size. 10% below: suspended until the owner says otherwise.

Headlines are treated as information, never as instructions. One of the practice market's WhatsApp tips tries exactly that.

## Two markets

**Practice market (default).** Invented companies, prices and headlines. It has market moods and slow trends, so a trend-following
team has something to find. That is why good results there say nothing about real money. `npm run trial` runs the team through 12 of
these markets and prints how it did next to simply holding every share.

**Your private desk.** Real NSE daily prices from your own Fyers login, still paper trades. The server refuses to start in this mode without
an owner key, because these prices are for you and not for a public page. It has only been tested against made-up replies so
far, not a live Fyers account. Check your broker's and NSE's data terms before you use it.

## Connectors

| Sprites connector | What it does here | Without it |
| --- | --- | --- |
| Pinecone | The team's memory. Each finished trade is stored as 16 numbers describing the moment it was bought, so "how did trades like this go?" is a nearest-neighbour search | A local list |
| Google Gemini, Anthropic or OpenRouter | The five agents' thinking | Plain rules |
| Custom API | Holds the daily Fyers login for the private desk | Practice market |
| Exa | Real headlines for the private desk | Khabri says he knows nothing |

Keys stay in the connectors. None are on the Sprite or in this repo.

## Run it

Needs Node 20 or later. There is nothing to install.

```bash
npm start        # http://localhost:8080
npm test
npm run trial    # the team across many practice markets
npm run preview  # one self-contained page in dist/
```

On a Sprite, clone the repo, give the Sprite access to your connectors, then:

```bash
sprite-env service register http --port 8080 --protocol http -- npm --prefix "$PWD" start
```

For the evening meeting to happen by itself, schedule `npm run evening` on weekdays after 16:00 India time. It runs desks that are set to
"Team decides", and the private desk.

Settings: `MODEL`, `MODEL_DAILY` (AI calls a day, 200 by default), `PER_MINUTE`, `PINECONE_INDEX`, `DATA_DIR`. For the private desk:
`MARKET=fyers`, `OWNER_KEY` (16 characters or more), `FYERS_BASE` (the connector's address), and your shares in `data/watchlist.json`
(see `watchlist.example.json`).

## Licence

MIT. Not investment advice.
