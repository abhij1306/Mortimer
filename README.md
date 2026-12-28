# Woolly Street

A trading team for Indian shares, run by AI agents and answerable to you.

Before NSE opens, the specialists study real data and report to a lead trader. The lead trader questions them, asks for more, and puts forward at most three trades. A risk manager argues against each one. You approve, reject or guide, and place any order yourself. The team learns from your real results and your words.

| Agent | Job | Data |
| --- | --- | --- |
| Bunty | Lead trader. Decides what to ask, what to propose and what to drop | Everyone's reports |
| Mausam Mausi | Market and sectors | NSE end-of-day data |
| Dr. Chartwala | Swing research. Invents ideas, then tries to disprove them on past prices | Up to 5 years of NSE daily prices, 50 large companies |
| Khabri | News, with a link for every item | Web search |
| Risk Aunty | Argues against each trade. Can shrink or refuse it, never enlarge it | The plan, the test, the news, what you hold |
| Munimji | Writes lessons, each tied to the trade or guidance it came from | Your real trades and your guidance |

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
