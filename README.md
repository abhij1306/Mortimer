# Mortimer

Mumbai lies under the sea by day. At night Monolith, the last AI company, lifts it out, lights the tables and waits. It prints the money, so it doesn't want yours. It wants to see what you do for it.

You are Mortimer: a suit, a gas mask and a suitcase. Cross the city, win at its tables, get your chips out, and pay the living tax by dawn.

**Play it: https://mortimer-bm4bt.sprites.app** (free, no sign-up, phone or computer, play money only)

![Mortimer in the alleys of the risen city](docs/street.jpg)

## A night

1. **The safehouse.** See what tonight costs: the living tax, the price of the skywalk, the cut on winnings, and whether the power will fail.
2. **The street.** The skywalk is safe and costs money. The alley is free, with drones, thieves, armed guards and coins in it. A gunsmith, a tailor and a courier's desk are on the way.
3. **The tables.** A live market, poker against agents who think, blackjack and roulette, by hand and in real time. Every table you sit at pays more and draws more attention.
4. **The way out.** Chips are worth nothing at home. The clearing terminal keeps 15 to 35% of what you won. The broker keeps 5%, and one time in ten he keeps half and is gone.
5. **Dawn.** Pay the tax, or take Monolith's loan and wake up in debt.

| | |
| --- | --- |
| **Rupee-Credits** | Air, trains, tolls and sleep are paid in these |
| **House Chips** | Only good at the tables |
| **Dark Data** | Found in the alley. Buys the illegal things: a price feed that runs ahead of everyone else, a visor that sees through the dealer's card, a second face |
| **Heat** | Winning and cheating raise it. Three alarms, and the last one sends hunters |

Playing it safe covers about four fifths of the tax. The rest has to come from a risk you choose.

![A table, seen through his mask](docs/table.jpg)

## Monolith reads you

Pinecone is Monolith's memory. Every choice made in the city is stored there as a moment, and before your next choice Monolith searches for the moments most like yours and seals a bet on what you will do. Fool it and it pays you.

- It bets on four choices: skywalk or alley, share with your rival or rob him, how much you bring to a table, and whether you sit down at one more.
- A moment is one document: a vector of ninety numbers (how things stand, how you chose tonight, how you chose on every night before) and one plain sentence, such as "150 short of the tax, just lost at blackjack, watched".
- One hybrid search ranks the vector and the sentence together and fuses both rankings. The nine closest moments vote, and your own count for more.
- The guess is sealed on the server before you choose. Afterwards the game shows it, with the memories behind it, and keeps score.
- The same memories go to Monolith's own mind before it speaks to you.
- It began with about 1,700 choices made by eight simple test players of ours (`scripts/seed-souls.mjs`). They are rules, not people. Everything since comes from play. Nothing about who you are is stored, only a random tag.

If Pinecone doesn't answer, the night goes on without the bets.

## Monolith is an agent

Each time you get up from a table, Monolith gets a report: what you won or lost, how you did it, what you owe, how hunted you are. It is a Claude agent with one aim, to keep you playing for as many nights as it can. It decides whether to leave the tables alone or lean on them, whether to offer you a loan and how large, and what to say to you.

- Leaning changes the tables themselves, within limits kept in code. It can't touch a hand already dealt.
- A player bled too fast goes home and teaches it nothing. One who wins too cleanly has to be slowed down.
- Visitors share a small daily allowance for its thinking. When that is spent, plain rules take its place and the game goes on.

The server keeps all the money. The page only draws the night and sends what you do.

## Run it

Needs Node 24. Claude is reached through an Anthropic connector on a [Sprite](https://sprites.dev) or with `ANTHROPIC_API_KEY`. Without either, Monolith follows the plain rules.

```
npm ci
node server.js     # http://localhost:8080
npm test           # no AI needed
```

Visitors can't spend anything until the owner sets a daily allowance. Every request is priced from the tokens it used and counted against a limit for the day and one for good (`src/agent/money.js`).

## How it fits together

| | |
| --- | --- |
| `src/world/shift.js` | The rules of a night: tax, tolls, heat, greed, debt, ways to cash out |
| `src/world/street.js` | One night on the server: the clock, the tables, and Monolith's decisions |
| `src/world/souls.js` | Monolith's memory of choices, in Pinecone, and its bets |
| `src/world/floor.js` | The live chart, blackjack and roulette |
| `src/world/cards.js`, `holdem.js` | Poker, and the agents who sit at it |
| `public/city/street.js` | The city from the side: walking, coins, drones, thieves, rain |
| `public/city/eyes.js`, `rooms.js`, `make.js` | The tables through his mask |
| `public/city/mumbai.json` | Where everything stands in Mumbai |

It runs on one [Sprite](https://sprites.dev): the page wakes when someone opens it and sleeps again when nobody plays. Claude and Pinecone are reached through the Sprite's connectors, so the machine holds no key.

## His day job

Mortimer also runs a crypto desk. It tests a trade idea against real past prices and says plainly when an idea is bad. Pinecone finds the moments in history whose chart looked most like today's. It is at [`/old`](https://mortimer-bm4bt.sprites.app/old): [docs/desk.md](docs/desk.md).

## Licence

MIT. The tables are drawn with [three.js](https://threejs.org) (MIT, licence in `public/lib`). The city was modelled and rendered in Blender with materials from [Poly Haven](https://polyhaven.com) (CC0). The fonts in `public/fonts` are under the SIL Open Font License. The desk's data sources and their licences are listed in [docs/desk.md](docs/desk.md#data).
