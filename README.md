# Mortimer and the Seven Doors

Run the buried city. Jump the pits, dodge the toasters, grab the chips. At the end of every street is a door, and behind every door is a game somebody else is also trying to win.

You are Mortimer: slot machine for a head, pink fur, no plan. The others are AI agents.

**Play it: https://mortimer-bm4bt.sprites.app** (free, no sign-up, phone or desktop, play money only)

![Mortimer running through the buried city](docs/street.jpg)

## The doors

| | Door | You against | The game theory |
| --- | --- | --- | --- |
| 1 | **Last One Off** | Scar, Vulture, Fallout | Chicken. The bus is sinking. First to jump pays. |
| 2 | **Two Keys** | Scar | The prisoner's dilemma, five turns, with a rival who counts. |
| 3 | **Toast** | All three | Guess two thirds of the average. It is about what they think you think. |
| 4 | **The Last Tank** | All three | The commons. What you leave doubles. What you all take is gone. |
| 5 | **Five Cabins** | Vulture | Colonel Blotto. You can't be strong everywhere. |
| 6 | **The Cut** | All three | The pirates' split. Propose, bribe, vote, throw somebody out. |
| 7 | **The House** | The House | It has watched all your other games and now it guesses your next step. |

Water is your life. Lose a game and you lose water. Run out and somebody screws you back together with half your chips.

![A game behind one of the doors](docs/table.jpg)

## The rivals are agents, not scripts

Each rival is its own Claude call with its own character, its own memory and its own secrets. It is told the rules, what is on the table and what it remembers, and it decides. No code picks a move for it.

- **They choose before you do.** Their choices are locked in while you are still thinking, and they never see yours.
- **You can talk to them.** Threaten, promise, flatter, or slide some chips across. They answer, and then they think again. Sometimes they even mean it.
- **You can listen in.** Chips buy you what one of them is muttering into its collar. What it says out loud and what it mutters are often two different things.
- **They remember you.** Break a promise at door 2 and Scar brings it up at door 4.
- **The House studies you.** It was told what you did behind the other doors, it has counted every step you ever climbed on its pyramid, and it bets on your next one.

What code does: the rules, the counting, the running and jumping, and making sure nobody cheats, the agents included (`src/game/games.js`).

## Memory with a shape (Pinecone)

Most agents look up memories by words. These rivals look them up by **situation**. A moment in a game becomes ninety numbers: which game, how far in, who is ahead, how dangerous it is. The nearest vector is the moment that felt most like this one. There is no embedding model in between.

| Slice | What is in it | What it is for |
| --- | --- | --- |
| `rival-scar`, `rival-vulture`, `rival-fallout`, `rival-house` | What you did to this rival, one slice each | Before deciding, a rival recalls the times you stood in a moment like this |
| `minds-…` | Every choice a rival really made | See below |

**When the AI money runs out, they play from memory.** Visitors share a small daily allowance. When it is spent, a rival looks up the most similar moment it has ever been in and does again what it really did then. It is a real choice, made earlier, and the page says so.

The memories hang on a random key in your own browser. No name, no address. "Start over, and make them forget me" erases them.

## Run it

Needs Node 24 and Claude, through an Anthropic connector on a [Sprite](https://sprites.dev) or `ANTHROPIC_API_KEY`. Pinecone is optional: without it the rivals keep their memories on disk.

```
npm ci
node server.js                     # http://localhost:8080
npm test                           # no AI needed
node scripts/play.mjs 6 3          # plays door 6 three times against the real rivals and prints what they say and mutter
```

Visitors can't spend anything until the owner sets a daily allowance. Every request is priced from the tokens it used and counted against a limit for the day and one for good (`src/agent/money.js`).

## How it fits together

| | |
| --- | --- |
| `src/game/games.js` | The rules of the seven games, pure and tested |
| `src/game/rivals.js` | Who the rivals are and how they are asked |
| `src/game/climb.js` | One player's climb: rounds, talk, bribes, memory, money |
| `public/game/track.js` | The seven streets and the physics. A small bot in the tests finishes every one of them, so none is impossible |
| `public/game/stage.js`, `rooms.js`, `kit.js` | The city, the rooms and everybody in them, all drawn by code |

It runs on one [Sprite](https://sprites.dev): the page wakes when someone opens it and sleeps again when nobody plays. Claude and Pinecone are reached through the Sprite's connectors, so the machine holds neither key.

Mortimer used to run a trading desk. It is still here, at `/old`: [docs/desk.md](docs/desk.md).

## Licence

MIT. Drawn with [three.js](https://threejs.org) (MIT, licence in `public/game/lib`). The fonts in `public/fonts` are under the SIL Open Font License. The old desk's data sources and their licences are listed in [docs/desk.md](docs/desk.md#data).
