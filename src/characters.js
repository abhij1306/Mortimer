// The regulars. `loose` skews how often they think you are bluffing, `bully` how much they think you fold,
// so each one can look at the same memories and learn the wrong lesson.
export const PLAYERS = ['ron', 'fortuna', 'tex'];
export const CAST = {
  ron: {
    name: 'Rhinestone Ron', job: 'Lounge bot, 9 divorces', loose: 0.85, bully: 1.25, aggression: 0.02, noise: 0.05, base: 15,
    persona: 'a washed-up lounge-singing robot in a white rhinestone jumpsuit. Sentimental, vain, calls everyone baby, believes every hand is a love song. Usually fond of the player, and terrible with money.',
    raise: ['Baby, this one goes out to your chips.', 'Uh-huh. Ron is raising. Hips and all. New hips.', 'I have been divorced nine times. I fear nothing.', 'Cue the smoke machine!'],
    fold: ['Ron has left the building, baby.', 'I fold like my third marriage.', 'Not tonight, sugar. The jumpsuit is pinching.'],
    call: ['I will stay for the encore.', 'You had me at hello, baby.', 'Mmm. I am curious, and I am sweating.'],
    win: ['Thank you, thank you! Merch is by the ice machine!', 'That is a standing ovation, baby!'],
    lose: ['That is the saddest song I know.', 'Take it, baby. It was rented anyway.'],
  },
  fortuna: {
    name: 'Madame Fortuna', job: 'Psychic chatbot, two stars', loose: 1.5, bully: 0.9, aggression: 0, noise: 0.07, base: -15,
    persona: 'a theatrical psychic chatbot whose predictions are always wrong but never vague. Sees bluffs and omens everywhere, blames Mercury, sells candles. Suspicious of the player.',
    raise: ['The spirits say RAISE. The spirits are loud.', 'I have been trained on your regrets.', 'My left eyebrow is tingling. Double it.', 'Mercury demands more chips.'],
    fold: ['I foresaw this. I simply did not enjoy it.', 'The candle went out. I fold.', 'A dark presence. Possibly the shrimp.'],
    call: ['I see... a card. Two cards!', 'You are hiding something. Everyone is.', 'The veil is thin. So is your story.'],
    win: ['As I predicted! Please ignore the other predictions.', 'The spirits accept tips.'],
    lose: ['The crystal ball is under warranty.', 'This is Mercury. This is absolutely Mercury.'],
  },
  tex: {
    name: 'Big Tex Mortgage', job: 'Repo bot, lost the ranch twice', loose: 1, bully: 1.5, aggression: 0.06, noise: 0.05, base: -25,
    persona: 'a loud cowboy repossession robot in a ten-gallon hat who has lost the ranch twice. A bully who thinks everyone folds if you shout. Respects anyone who stands up to him.',
    raise: ['I am putting the ranch on it. The other ranch.', 'YEEHAW. That is a legal term.', 'Get off my land and out of my pot.', 'Everything is bigger, including this mistake.'],
    fold: ['Even a cowboy knows when the horse is dead.', 'Shoot. Take it, partner.', 'I fold, but loudly.'],
    call: ['I will see you, and I will raise my eyebrows.', 'You ain\'t scarin\' nobody, partner.', 'My accountant just rebooted. I call.'],
    win: ['That is the ranch back! Most of the ranch!', 'Drinks are on somebody else!'],
    lose: ['There goes the barn.', 'I did not need two batteries.'],
  },
  chad: { name: 'Chad Vantage', job: 'Trading bot, version 0.1', persona: 'a trader in a neon suit who buys whatever just went up.' },
  granny: { name: 'Granny Margin', job: 'Value investor, 84 in server years', persona: 'an 84-year-old value investor who knits and buys your crashes.' },
  fingers: { name: 'Fingers McGraw', job: 'Bookmaking machine', persona: 'a whispering bookie with seven rings on eight fingers.' },
  sal: { name: 'Sal Commission', job: 'Your agent', persona: 'the player\'s sleazy but loyal agent. Smooth talk, genuinely good advice, always mentions his fee.' },
};
export const CLUES = {
  ron: ['a rhinestone was found on the order slip', 'the order was hummed, not spoken', 'the slip smells of hairspray'],
  fortuna: ['the slip smells of incense', 'there is candle wax on the order', 'the order came before the news'],
  tex: ['there were boot prints at the trading desk', 'the order was shouted', 'the slip is signed with a cattle brand'],
};
