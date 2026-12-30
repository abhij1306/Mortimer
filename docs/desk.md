# Mortimer's old job: the trading desk

This is what Mortimer did before he went out into [the city](../README.md). It still runs, at `/old` on the same server.

The humans left. The market didn't. Mortimer is the machine that kept it open: an AI agent who runs a crypto trading desk and answers to one human, you.

You tell Mortimer what you want in your own words: "Bitcoin feels weak. Find me one trade with small risk." It says how it will go about it, picks which specialists to send, makes them answer each other, and comes back with the few trades that survive, or with none.

You can step in while they work and it changes course. You can approve a trade, reject it or argue with it; if your argument holds, it cuts or withdraws the trade, and it remembers what you told it. Anything Settings can do, you can also just ask for.

Visitors meet him as a neon slot machine that talks them out of it. His neon eyes follow you and glare when the answer is no (`public/eyes.js`). Pull, and it deals a random trade on a real coin. Or type one: "Should I buy Dogecoin for two months?" A hundred bulbs light up, red for every past trade in a hundred that lost, and Mortimer says NO, NAH or, now and then, MAYBE. "Talk him into it" makes him try 48 versions of the same trade. Every number is worked out by code from past prices (`public/plain.js`, `src/ghosts.js`, `src/why.js`); his jokes are written ahead by the model, and a line with a number he wasn't given is thrown away (`src/agent/mouth.js`).

Behind the door are the fights: real runs his crew did, retold one speaker at a time, with the full record one press away.

![Mortimer's front page: a neon sign, three reels and a red button](mortimer.jpg)

**This is not financial advice.** Nothing here can place an order, and it has no exchange account. Every call is followed on real prices afterwards and scored, approved or not.

| Agent | Job | Instruments |
| --- | --- | --- |
| **Mortimer** | Leads, weighs the crew against each other, answers to you | Sends specialists, proposes calls, changes settings you ask for |
| Fallout | Market regime | Trend, breadth, what followed the same conditions before |
| Scar | Technical analysis | Charts, coin rankings, a rule tester on years of real candles, tools it builds itself |
| Geiger | Bitcoin options | Volatility, skew, eight structures with a known largest loss |
| Vulture | News and events | Web search, and what similar past events did to the price |
| Leech | Futures positioning | Funding, open interest, which side is crowded |
| Gravedigger | On-chain activity | Holder profit, active addresses, coins moving to exchanges |
| Warden | Risk for the whole book | Argues against every call. Can shrink or refuse it, never enlarge it |
| Coroner | Results and lessons | Examines calls that ended |

You can switch any specialist off, give it its own orders, or hire a new one by describing it.

## Bring it a trade

Anyone can open the page, name a coin, a holding time and a way out, and see every past trade that looked the same on its first day, drawn until it ended: how many lost money, how fast, and which of them were FTX's or Terra's token. "The same" means four plain facts: which side of its 200-day average the coin is on, how far it has fallen from its high, how much it moves in a day, and which side of its own average Bitcoin is on. This runs on prices alone, with no AI, so visitors can't spend the owner's money. The crew uses the same instrument before it argues for a call.

After a no, ask what it would do instead (`src/offer.js`). It tries five other ideas on the same past prices: better terms, another coin, the same coin later, a Bitcoin option position with a known largest loss, and doing nothing. The ones that failed since 2025 are crossed out in front of you.

## He never forgets a chart (Pinecone)

Most agents keep words in a vector database. Mortimer keeps shapes. Ninety days of a coin become ninety numbers, centred and brought to length one, so the nearest vector is the past moment whose chart looked most like today's. There is no embedding model in between: the vector is the market itself.

**Four agents, four memories.** The same ninety days look different to each of them, so each has a namespace of its own and searches only that one. All four searches go out at once.

| Namespace | Agent | What the ninety numbers are |
| --- | --- | --- |
| `scar` | Technical analysis | The price |
| `fallout` | Market regime | The race with Bitcoin |
| `leech` | Futures positioning | How busy trading was |
| `warden` | Risk | How wild the days were |
| `table` | Everybody | What the crew said and ruled in earlier fights |

That is 119,623 shapes from 30,125 moments since 2017, in one index, with coins that later collapsed included.

- **Who does it look like?** On the page, your coin is drawn over its nine closest look-alikes, with what each did next. Usually the faces match and the endings don't.
- **The line-up.** One search for each coin he follows, among only the moments after which a coin lost 90% within a year.
- **While they argue.** Each agent can call `seen_before`, which searches its own slice and tells it what the others' slices say.
- **What a fight settled.** Afterwards, every finding and the ruling are filed in the shared `table`, under the shape the chart had that day. Before the next fight Mortimer reads that table with one request that ranks by shape and by words and lets Pinecone fuse the two. So a fight over one coin can be remembered when another coin's chart starts to look like it.

It uses the documents API: a dense field for the shape, a full-text field for what was said, filters that run before the ranking (nothing recent, nothing far wilder or sleepier), and reciprocal rank fusion on the server.

**Does it predict anything? No.** `scripts/test-shapes.mjs` asked about 1,900 old trades from 2019 to 2022, knowing only what was known on each day. Look-alikes called up or down right 53 times in 100, and always saying no was right 56 times. The test was run twice, the second time after the matching was made stricter; the first gave 52. The page calls it a coin toss under every chart, and the agents are told the same. A twin shows what can happen, not what will. A match only counts if its ending was already over, and the result is read from the price table, never from the index.

If Pinecone doesn't answer, that one screen says so and everything else works. The code is in `src/shapes.js`, `src/twins.js` and `src/faces.js`; the tests are in `test/faces.test.js`.

## Bring it your own rule

Type a rule in plain words, such as "Buy any coin that falls three days in a row, sell after two weeks". It says the rule back, tests it on every coin that was ever in the top 40, costs included, and counts how many rules you have tried, because every try makes luck more likely. Then it can try to repair the rule (`src/mend.js`), one change at a time, choosing only on prices before 2025. The years after decide whether the repair was real. Most are not.

## Ask it anything

Type a question the way you would say it: "I bought Solana at 180 and I'm down bad. Sell or hold?", "SOL or ETH for 3 months?", "Doge fell 60%, so it has to bounce", "How do I bet on a crash without losing my shirt?" Mortimer (`src/agent/expert.js`) works out what is really being asked, looks it up with tools while you watch, and answers with the evidence and its limits. A reason you give is turned into a test on every large coin since 2017. Rent money and loans are refused before any odds are looked at. A plain trade goes straight to the machine and a rule straight to the tester, with no AI.

He may only quote figures that a tool returned or that you said; code checks every sentence and drops the rest. The large figures on the page are written by code. He can look things up and nothing else: no order, no setting, no call of the desk can be reached from there. It is paid from the visitors' allowance, and when that is used up the page reads plain words by code instead.

He remembers you (`src/visitors.js`): the coins you said you hold, how you like to trade, what you asked and what he said, and what the price did since. The notes open only with a random key in your own browser. There is no name, address or sign-up, he is told to leave private life out and code refuses notes that mention it, and one press erases it all. Notes nobody comes back to go after 60 days.

## Let its agents fight over your trade

The owner can set aside a little AI money for visitors, off by default. A visitor's trade is then argued over live by several agents with real tools (`src/agent/door.js`), and ends in a ruling. The visitor supplies a coin and two numbers and no words. The money is set aside on disk before a fight starts, so a crowd can't go past the limit.

## It marks its own homework

When Mortimer says "82 of 100 trades like this lost money", is he any good at it? `src/learn.js` makes him answer thousands of old questions again, one for every coin on his list twice a month since 2019, each time knowing only what was known that day, and compares his odds with what happened.

The owner can then send him to study (`src/agent/student.js`). He reads where he was most wrong on trades that ended before 2023, thinks of a change to how he picks similar days, rehearses up to six ideas on those years, and sends one into an exam on 2023 and 2024. Code marks it. A change stays only if it beats his present way by more than luck explains, whole months counted as single blocks, and every exam he has ever sat raises the bar. Years since 2025 are shown afterwards and decide nothing.

A change that stays is used for the next visitor's question, and the owner can undo it. The only thing he can change is which past days count as alike: not the questions, the marks, the money, a limit or a permission. Nothing visitors say feeds into it, and it never runs on a schedule. Every attempt is on the "His track record" page, the failures included. His first one failed.

## It builds its own instruments

When the ready-made measures can't say what an agent means, it writes a small function of its own. The Sprite runs that code over every day of every coin since 2017, about 600,000 times, and hands back how its values spread. Then the idea has to survive the same tests as any other. The code, its author and its results are on the page under What works.

Code written by an AI that also reads the web is not trusted (`src/forge.js`, `src/bench.js`). It runs with no network, can't start another program, can't write a file, can read only the price table, and is stopped after a minute. It is given one day at a time with nothing after it, so it can't look into the future even by mistake.

## It keeps its own hours

You run the agents when you like, with one button. If you want them every day, switch that on in Settings and pick a time: Mortimer then sets its own alarm on the Sprite (`src/alarm.js`), wakes, holds the shift and goes back to sleep. It is off until the owner confirms it, and neither a restart nor an update can switch it on. A shift that breaks off is tried once more.

## What the agents decide, and what they can't

Claude chooses every question, test and proposal, and decides who works on what. Nothing is scripted. If it can't be reached, the work stops and says so.

Code does the rest, and no agent can talk its way past it:

- **Limits** (`src/settings.js`, `src/risk.js`): risk per call, across the book, in one coin, in options, and in a 25% fall of Bitcoin. A change that adds risk waits for the owner's own click, even when Mortimer was asked to make it.
- **Evidence**: no call without a tested rule, a priced option position, or a page the news search really returned. No odds far above what the test achieved.
- **Arithmetic**: every price, size, stop, break-even and loss is computed from market data. The agents never write a number onto a call.
- **Money** (`src/agent/money.js`): each AI request is priced from the tokens it used. There is a limit for the day and one for good.

## How a rule is tested

- Daily candles since 2017, on each day's 40 most traded coins as they were on that day, so coins that later collapsed are included. Stablecoins, wrapped coins and copies are left out.
- Stops and targets are checked inside the day. If both were touched, the stop counts. A gap fills at the open. Each trade pays 1% in fees and slippage.
- The result is compared with ordinary buying of the same coins, both halves of the period have to hold up, and every rule ever tried raises the bar for all of them, the first one included.
- The desk's own code is also sent back to 2020 (`src/walk.js`): it grades the textbook rules only on trades that had ended by then, sizes them within the owner's limits and follows them day by day. The result is on the page next to simply holding Bitcoin, whichever way it falls. The AI takes no part in it, because a model already knows how those years ended.

The desk starts with 20 well-known rules. Most of them fail, and the page shows that.

Every rule must also earn its place on trades that ended before 2025. Rules that didn't are retired and can't support a trade. Trades begun since were looked at once, afterwards. The 4 textbook rules that were kept made 0.6% a trade, against a loss of 1.3% in Bitcoin on the same days; that lead over Bitcoin could still be luck (16%). The 16 that were retired lost 4.3% a trade. The whole period had been seen before this split was made, so it is a fair check, not a perfect one.

## What to be careful about

- Option premiums are estimates worked out from published volatility, with trading costs added. They are not quotes. Against real Binance quotes from June to October 2023, the desk's buying price was about 7% dearer than the real one and its selling price about the same, so it errs against itself. The volatility record starts in June 2023, so no option test here can prove much.
- Futures funding arrives in monthly files, so it can be weeks old. Every figure carries its date.
- Prices are daily. This desk is not for trading within the day.

## Data

| Source | Used for | Licence |
| --- | --- | --- |
| [Coin Metrics](https://coinmetrics.io) community data | Prices, volume, blockchain activity | [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) |
| [Binance Vision](https://data.binance.vision) | Candles, funding, open interest, older option volatility | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) |
| [Derivasys](https://derivasys.com) | Bitcoin option volatility | Research Artifact Licence, shown as credited excerpts |

The data is downloaded when the desk runs. It is not part of this repository or its MIT licence. The fonts in `public/fonts` are under the SIL Open Font License.

## Run it

Needs Linux with Node 24 and Claude, either through an Anthropic connector on a [Sprite](https://sprites.dev) or `ANTHROPIC_API_KEY`. On a Sprite no key is stored: the connector's gateway adds it. Two more kinds of connector are optional: Pinecone gives the desk its memory for charts and one for old findings it can search by meaning, and Exa or Tavily gives Vulture its web search, counted and capped in `src/web.js`. Without a search connector it uses Claude's own.

```
npm ci
node scripts/build-market.mjs data     # once; downloads the market library
node scripts/fill-shapes.mjs data      # once, optional; loads the chart shapes into Pinecone, fits the free plan
node server.js                         # http://localhost:8080
```

The owner's code is written to `data/owner-code` on the first start. Without it, a visitor can watch the shared shifts and test a rule on past prices, but can't give orders or cause any AI use beyond the visitors' allowance, which is off until the owner sets it. The owner can make a new code in Settings, which ends the old one and every device that used it.

```
node scripts/ask.mjs "Are Bitcoin options too dear today?"
npm test
```

## How it fits together

`server.js` serves the workspace and streams what happens. `src/agent/desk.js` holds the one ongoing conversation with Mortimer; each specialist it sends is a fresh agent with its own instruments (`src/agent/crew.js`, `src/agent/loop.js`). The market library runs in its own process (`src/worker.js`) and leaves when it has been quiet for ten minutes. Everything on the page, including the crown that lights up, comes from the real run.

The desk is built on [Sprites](https://sprites.dev): the page wakes when someone opens it, stays awake while the crew is working, and sleeps again after. Claude, Exa, Tavily and Pinecone are reached through Sprites connectors, so the machine holds none of their keys.
