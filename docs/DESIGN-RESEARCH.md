# Pointer Defense — design research

What the two genres and the psychology literature actually say, and what it obliges this game to do.

Status: research, 2026-12-05, revised 2026-12-07 (ownership and loss). This is not the specification. `docs/design.md` is the specification.
Where this document and that one disagree, the specification wins and this document is wrong until
it is corrected with an argument.

Every claim carries a source. A sentence marked **(inference)** is mine and no source says it.

---

## 1. What this game is, in the genre's terms

Pointer Defense sits between two genres that both descend from a joke.

Incremental games began with Progress Quest (2002), "a self-playing RPG that cannot be affected by
the player" — the GDC 2015 account of the genre's history gives that as the origin, followed by
Cow Clicker, Candy Box, and Cookie Clicker, which was itself "a parody of Candy Box"
([Game Developer, 2015](https://www.gamedeveloper.com/design/the-rise-of-games-you-mostly-don-t-play)).
Tower defense began with Desktop Tower Defense in March 2007, built in Flash by Paul Preece, played
15.7 million times by July that year
([Wikipedia](https://en.wikipedia.org/wiki/Desktop_Tower_Defense)). Where the genre *began* is
contested — three accounts are in play, and §6.8 sets them against each other because the argument is
really about what counts as a tower defense.

Both genres are usually described as jokes that got out of hand. Ours is a Win95 desktop that is
also a game, so the joke is in the same family. That is worth remembering when the design gets
heavy: the genre's best work is not solemn.

---

## 2. The maths of an incremental economy

### 2.1 The seesaw

Anthony Pecorella's three-part *The Math of Idle Games* (Kongregate, MIGS 2016) is the standard
reference. It states the core relation plainly: costs grow exponentially while production grows
linearly or polynomially.

```
cost_next        = cost_base × rate_growth^owned
production_total = (production_base × owned) × multipliers
```

AdVenture Capitalist's Lemonade Stand, as published: `rate_growth = 1.07`, `cost_base = 4`,
`production_base = 1.67/sec`. Owning ten gives `cost_next = 4 × 1.07^10 = 7.87` against
`16.7/sec` of income
([Part I](https://www.gamedeveloper.com/design/the-math-of-idle-games-part-i)).

He also publishes the closed forms for buying in bulk, which are worth having because they remove a
loop from the hot path:

```
cost of n more   = b · r^k (r^n − 1) / (r − 1)
max affordable   = floor( log_r( c(r − 1)/(b·r^k) + 1 ) )
```

with `b` base price, `r` growth rate, `k` owned, `c` currency on hand, `n` to buy.

**Where Pointer Defense already sits.** Our upgrade costs step by `base × {0.9, 1.6, 2.9, 5.2}` —
each tier roughly 1.8× the last, a far steeper curve than AdCap's 1.07 per generator. Our income is
polynomial (`valueScale` is `1 + 0.06·(w−1)` to wave 50) while enemy HP compounds past wave 20
(`4.42 × 1.015^(w−20)`). That is the seesaw, deliberately tipped: HP outgrows value, and
`docs/design.md` §8.3 says so.

### 2.2 The newest generator always wins

The finding with the most direct consequence for a tower ladder is buried in Part I. Simulating
AdVenture Capitalist's five generators under optimal buying:

> "the newest generator is nearly always dominant once it can be purchased. That's not very
> interesting for the player, though. It means that older generators are largely irrelevant and
> removes any interesting decisions."

His fix is not to change the cost curve. It is to vary the milestone-multiplier schedule per
generator, so that "different generators take priority and have the biggest impact on income… The
player gets to try to identify these priorities (they won't always be obvious right away), and this
provides more variety and less predictability."

**This is the argument against a pure tier ladder.** §6.2 gives every tower the same ladder, and if
tier 4 is always better than tier 3 per salvage spent, the board collapses into "build the best
tower". Branching (§6.3) is the stronger answer than multipliers, because a branch is a change in
kind rather than a change in magnitude — but the ladder still needs its own schedule, and that
schedule should be checked rather than assumed. **(inference)**

### 2.3 Prestige

Pecorella gives two purposes and three published formulas
([Part III](https://kongregatedev.ghost.io/the-math-of-idle-games-part-iii/)):

- The ladder: "It gives players the ability to reset with a huge boost that gives a sense of power
  and progress."
- The rein: "They rein growth back into a more manageable number."

| Game | Formula | Currency base | Doubling requires |
|---|---|---|---|
| Realm Grinder | `p = (√(1 + 8·c_M/10^12) − 1) / 2` | max earned | 4× earnings |
| AdVenture Capitalist | `p = 150·(c_L/10^15)^0.5` | lifetime | ~3–4× |
| Cookie Clicker | `p = (c_L/10^12)^(1/3)` | lifetime | ~8× |

The Realm Grinder formula is reconstructed from the derivation Pecorella gives rather than read off
the page: the article states `c_M = 10^12 · p(p+1)/2` and solves the quadratic, and the archived
LaTeX renders mangled. The AdVenture Capitalist formula is quoted as the page prints it, with the
same caveat.

In his GDC talk — the transcript, not the article — Pecorella names the moment the loop needs the
reset, and it is a feeling rather than a number:

> "this is not a hard wall the game is not saying you have to progress but it's going to start
> feeling slower and slower and the player is going to be getting a little bit bored until they get
> the option to do a prestige"

He returns to that "not a hard wall" framing when discussing how a game ends a session: the player
decides to leave, "the game is not saying you can't do anything else", and that ownership is what
makes the decision feel clean rather than forced
([*Idle Games: The Mechanics and Monetization of Self-Playing Games*, GDC 2015](https://www.youtube.com/watch?v=Lu-RjxeDpU8)).

**Our** prestige is gated at wave 50 and priced as `rp = floor(2.2 · sqrt(totalSalvageEarned / 900))` — a square root, in the Realm
Grinder and AdVenture Capitalist family, not Cookie Clicker's cube root. The consequence is
arithmetic: **salvage must quadruple for the next reboot to pay double.** §12.1's own table shows
20,000 → 10 RP and 500,000 → 51 RP, a 25× increase in salvage for a 5.1× increase in points, which
is the square root doing its job.

Whether that is the right steepness is a question for the harness, not for prose: the test is
whether a competent player's salvage actually quadruples across the band the tree is meant to open
up. If it does not, the tree stalls and the fix is the exponent, not the payout. **(inference)**

---

### 2.4 How big a step has to be seen

Eric Guan's *Idle Game Design Principles* puts a number on something most designs leave to feel:
perception is logarithmic, so a gain only registers against its own baseline if it clears a
just-noticeable difference — his figure is about 20%, illustrated with beans: 5 to 6 is obvious,
100 to 101 is not, and 100 to 120 is the same 1.2× as 5 to 6
([Substack](https://ericguan.substack.com/p/idle-game-design-principles)).

His own numbers are worth recording along with the objection a commenter raised against them: he
scales production worth by ×1.1 per level and cost by ×1.15 per level. A reader immediately pointed
out that if 20% is the perceptual floor, ×1.1 is below it. He defends the pair as a tuning ratio
rather than a perception claim, and the exchange is the most useful part of the piece.

**What this means for us.** §12.2's spec tracks give "+2% tower damage" per point. One purchase is a
tenth of a just-noticeable difference: a player who buys one CPU level cannot feel it. Twenty levels
is +40%, which is felt. That is an argument for presenting the track's total and the breakpoint
("CPU 20/20 — +40% tower damage") rather than the increment, and for keeping the *perceptible* unit
of purchase at the tier upgrade, where the change is qualitative.

It is also an argument against adding more +small% nodes. **(inference)**

## 3. What the makers say about why any of this works

**Orteil, on Cookie Clicker** — the most useful admission in the genre:

> "Cookie Clicker was made as a joke but took off almost immediately, which perplexed us very much
> at first. It wasn't meant to be fun! We just tapped into the core psychological appeal behind a
> lot of games: getting something done."

And the sentence that explains the whole genre's audience:

> "Life is a confusing mess where progress is often unclear and unrewarding, but video games make
> goals much more explicit; for idle games it's as bare-bones as making a number go up."
> ([Vice, 2021](https://www.vice.com/en/article/cookie-clicker-wasnt-meant-to-be-fun-why-is-it-so-popular-8-years-later/))

The same piece contains the cost. A player with thousands of hours: "I love the feeling of gradual
progression and unlocking things with minimum input… they were too consuming of my time. They're
designed to be played for long periods of time and they do their jobs a little too well." And
Orteil on endings: "I don't think I'm very good with endings."

**Frank Lantz, on Universal Paperclips**, is the counter-example — a clicker with a designed ending
and a thesis:

> "I want the game to be a bit of 'playable philosophy' in the sense that it gives you direct,
> first-hand experience of what it means to pursue an arbitrary goal with dogged determination and
> with all your imagination and creativity and cleverness."
> ([PCGamesInsider, 2017](https://www.pcgamesinsider.biz/interviews-and-opinion/66271/interview-paperclips-developer/))

**A Dark Room** was built in "a few months" by one person, inspired by Candy Box, and its iOS porter
describes the work that mattered:

> "If the pacing wasn't perfect, gamers would lose interest and delete the app. I playtested the
> game, over, and over again. I was painfully critical about the lulls in the gameplay and thought
> hard about what parts of the game needed to change to keep the player curious."
> ([Pocket Gamer Biz](https://www.pocketgamer.biz/shedding-light-the-making-of-a-dark-room/))

The lesson across all three: the numbers are the floor, not the ceiling. What people remember is
whether the shape of the experience was authored.

### 3.1 How a studio actually balances: Slay the Spire

Anthony Giovannetti's GDC talk on **Slay the Spire** is the most useful thing in this bibliography
about the *practice* of balance, and it transfers to a tower defense wholesale
([*Metrics Driven Design and Balance*, GDC 2019](https://www.youtube.com/watch?v=7rqfbvnO_H0)).

His definition of the goal is the sentence to hold on to:

> "by balanced what we mean is that every card should have its place and this extends to everything
> not just cards but the relics the events the monsters in the game… note that 'have a place' is very
> different than everything should be equal to each other"

That is exactly the standard rule 3 needs. A tier that is weaker but situationally correct has a
place; a tier that is never correct does not, and is a balance bug rather than a design choice.

Three practices come with it:

- **An in-house metrics server.** On death or victory an anonymous run report is sent back: the
  enemies, cards, relics, events, choices, and how long the run took. Decisions are made against it
  rather than against arguments.
- **A caveat about it.** "metrics are just one tool in your designers toolbox… sometimes other
  factors can cause the data to lie to you." His example is a card that looked over-picked in the
  data because it was *offered* more often, not because it was strong.
- **A difficulty ladder as content.** Twenty Ascension levels unlocked one at a time, so "as players
  skill improves so too will they climb up the ascension" — progression that measures the player
  rather than rewarding the account.

For a game with a hundred waves, a Restore tree and an endless annex, the run record is already the
instrument. The missing half is that nothing currently reads it. **(inference)**

### 3.2 Three more voices, and the ending question

**Pedro Furtado, *Lessons of my first incremental game*** (Game Developer, 2018). His retrospective
is mostly a list of things he would do differently, and the largest is ordering:

> "The other one thing I would change is to forbid myself from giving the game a context and story
> until I knew I had: Meaningful gameplay / Complex enough mechanics that makes content take time to
> consume / Ease of content creation."

He adds that in his case "the story was carrying the game". For us that is a check on the Win95
fiction: the desktop is a strong frame, and a strong frame will cover for weak mechanics for about
an hour. **(inference)**

**Rambling About Games, *The Wide World of Incremental Games*.** A long critical survey whose
closing judgement is the sharpest sentence in this bibliography:

> "It should probably have an ending. It seems like pretty consistently, the games that are meant to
> end, are the ones that end up being the best… Any progress-based game will go off the rails if
> left without content updates for long enough… We should derive value in meaningful interactions
> between the player and the software, not how big the number on the screen gets."

That is the same conclusion Orteil reaches from the inside ("I don't think I'm very good with
endings") and Lantz reaches by design. Three sources, one answer: **a wall is a feature**. Our run
already has one — 100 waves, then endless — and the endless mode should be an optional annex, not
the intended destination.

**Eric Guan, *Idle Game Design Principles*.** His design uses "clocks" to set a return cadence:
"Cows cap every 20 minutes. Cheese-producing Creameries cap every 5 hours. Engine-producing Shipyards
cap every 2 days", deliberately spaced so a player can succeed at some and fail at others and still
feel competent. It is a clean solution to a real problem, and it is exactly what rule 5 in §8
refuses: a clock that punishes absence is an appointment mechanic wearing a different hat.

If we refuse clocks, the cadence has to come from somewhere else. Ours is the run: a 45–90 minute
sit-down with a definite end, and a daily challenge that is an offer. That is a different shape of
retention — session-based rather than check-in-based — and it is the honest reason our player counts
will never look like an idle game's.

---

## 4. What the incremental community insists on

The subreddit's own design thread, recovered from the Wayback Machine (17 archived comments, Dec
2021, [thread](https://www.reddit.com/r/incremental_games/comments/rpo5ap/incremental_game_design_and_best_practices/)).
These are players, not developers, and they are blunt:

- "Don't use click/tapping as a mechanic. It's universally hated and just forced people to use
  auto-click or tappers."
- "if you have to mash that button many times in a row to make anything meaningful, you fucked up."
- "make sure to have 'enough' unlocks in the first 10 minutes then first hour."
- "when I say unlocked I mean unlocked not technically you can now open the tab but it won't do
  anything practical for another 16 hours."
- "nothing worse then the end of the game being waiting for a basically timer to go off."
- "If the player does the same thing alot, make it automatable later on."
- "Numbers growing up are good, but numbers changing would around them is better."

The first two matter to us more than the rest, and §5 deals with them.

---

## 5. The clicking problem, stated honestly

The most common advice in the genre is that our core verb is bad. That advice is correct **for an
idle game**, and the reason is precise: in an idle game a click is a *rate* with no decision in it.
Nothing about where you click or when changes the outcome, so the optimal play is to automate the
click away. A mechanic whose best case is its own removal is not a mechanic.

Pointer Defense's click is a different object. It has a target, a weak point, a crit and a
1.5×/2× premium; it is aimed rather than repeated. But the community's complaint still converts
into a test we can run on ourselves:

> **If a player could install an autoclicker and the game got better, the click was a treadmill.**

Our answer has to be structural, not rhetorical. §9.2's overclock ladder automates the *rate* while
the mark (§9.4) and Manual Override (§9.5) demand the *aim*. The design holds only if the click's
share of income decays as automation rises while its share of *skill expression* does not.
**(inference)**

This is the highest-risk assumption in the game and it deserves a harness check rather than a
paragraph.

---

## 6. Tower defense: two schools, and where we sit

### 6.1 Desktop Tower Defense (2007) — the mazing school

The original is almost exactly our board's ancestor. Its Wikipedia entry describes the geometry we
use:

> "Unlike many other tower defense games, the path of the creeps themselves is not set; instead, the
> towers built determine the path of the creeps, who take the shortest path they can find to the
> exit. The game does not allow the player to make an exit completely inaccessible, but key
> strategies revolve around guiding creeps into lengthy, meandering corridors."

It also has the features we inherited: waves with immunities and resistances, **flyers that ignore
the maze**, boss waves of one or two large creeps, three difficulties, and challenge modes — "The
100", where the player defeats 100 levels of successively difficult creeps, and "3K Fixed", a
fixed-budget build. Lives are not regenerated.

That last detail is our integrity rule, fifteen years earlier: §11's "Integrity never regenerates:
the run's mistake budget is spent, not healed."

### 6.2 Kingdom Rush (2011) — the fixed-lane school

Ironhide's game went the other way: "Each level is composed of a number of pre-set roads, which the
player can place defensive towers around" ([Wikipedia](https://en.wikipedia.org/wiki/Kingdom_Rush)).
Built in six months by three people in Uruguay, it became the reference implementation of the
opposite philosophy.

The trade is now clear, and it has not changed in fifteen years:

- **Mazing** makes the board the puzzle and the player's creativity the content. It also produces a
  degenerate optimum — the longest corridor — which the designer must forbid somewhere.
- **Fixed lanes** make tower choice the puzzle and the designer's level the content. It removes the
  degenerate optimum and also removes the discovery.

We chose mazing, with pathfinding that recomputes and a no-build rule to prevent a sealed exit. That
is the DTD answer, and DTD's own success (15.7 million plays in four months) says the choice is not
a niche one.

Ironhide's own account of how the series stays alive is a rule about what a sequel owes the last
one: "All Kingdom Rush need to have something fresh compared to the last one"
([Game World Observer, 2018](https://gameworldobserver.com/2018/12/06/ironhide-long-fans-love-kingdom-rush-will-continue-working)).
For *Vengeance* the fresh thing was structural rather than cosmetic: "players can choose and combine
up to 16 different new towers" before the battle, chosen from a larger pool. Restricting what is
available per level is one of the few reliable answers to the one-optimal-build problem, and it is
cheap to copy — our tower roster could be a per-map choice rather than a global menu. **(inference)**

### 6.3 Plants vs. Zombies — the onboarding school

George Fan's GDC 2012 talk, *How I Got My Mom to Play Through Plants vs. Zombies*, is the best
published account of teaching a defense game to someone who does not play them. The talk's own
summary, and its transcript, give six takeaways
([Game Industry Library](https://gameindustrylibrary.com/documents/how-i-got-my-mom-to-play-through-plants-vs-zombies)):

1. Put instruction inside the loop, not in text before it.
2. Introduce mechanics only when they are immediately relevant.
3. Use real-world analogies to cut cognitive load.
4. Use economic constraints to nudge players toward the right strategy without telling them.
5. Keep text minimal and direct.
6. Communicate with icons and shapes rather than dialogue.

His concrete example is worth quoting because it is the same problem we have:

> "the idea of an economy in a video game is not someone and it's not something that everyone
> understands… she would neglect planting sunflowers and her lawn would look something more like
> this and this is fine for the early levels in the game but it's not you're not going to beat the
> game playing playing this way"

Their candidate fixes were: make resources drop from kills like a normal tower defense; explain in
plain language; start the level with a column of sunflowers already planted; or reserve lawn space
for them. Note that the first option — collapsing the economy into kill-income — is what our design
deliberately refuses, because the separate click economy is what makes the game ours.

And the outcome: "I felt we did such a good job of teaching the game, we didn't need a help section."

**Pointer Defense has the sunflower problem.** A new player will build towers and ignore clicking,
because building is the legible action and clicking feels like busywork. Waves 1–10 are where that
gets fixed, and §3's hybrid rule is the mechanism: the first waves must be survivable by clicking
alone, so that clicking is *seen* to pay.

### 6.4 The hybrid precedent: Sanctum (2011)

Sanctum is the closest published relative to what we are building, and its designer names our exact
problem. Asked why put a tower defense in first person, Coffee Stain's Anton Westbergh answered:

> "A common critique about Tower Defense games is that you're just a spectator. The first person
> perspective changes this and engages the player to become an important part of the defense.
> Sanctum gives a new level of depth as you always have to consider whether to upgrade your own
> weapons or the towers."
> ([Fragtopia interview, 2011, archived](https://web.archive.org/web/20121216002747/http://fragtopia.com/wordpress/?page_id=1316))

Two things follow. First, the complaint being answered — "you're just a spectator" — is the same
complaint our hybrid rule exists to answer, and it is a complaint about the genre, not about one
game. Second, the decision it creates is the right shape: **your own power or the towers**, every
wave, with a fixed budget. That is §3's hybrid rule with the sign flipped: they spend on themselves
with aim, we spend on ourselves with clicks.

The difference matters. In Sanctum the body on the board is a gun, so being present is immediately
fun. In Pointer Defense the body on the board is a cursor that earns, so being present has to be
made worth it by the economy rather than by the verb. If clicking ever stops paying, the player will
correctly conclude they should be watching. **(inference)**

### 6.5 Bloons TD 6, as a set of solved problems

BTD6 is the genre's commercial peak — 2018, Ninja Kiwi, 3D, four-player co-op, still shipping updates
in 2026 — and every one of its systems has been iterated in public for eight years
([Wikipedia](https://en.wikipedia.org/wiki/Bloons_TD_6)). Its relevance is not any single mechanic but
the demonstration that a tower defense can carry years of content by adding towers, heroes, maps and
difficulty tiers on top of one unchanged loop. That is a warning as much as a model: content volume
substitutes for design only while the loop holds. As a set of solved problems, its systems are worth
reading one by one:

- **Upgrade paths are capped asymmetrically:** "up to five times in one path, and 2 in another."
  That cap is what makes a tower's identity legible — you cannot have everything, so the choice of
  path is the build.
- **Upgrades must be unlocked by XP** before they can be bought, so the ladder advances on play
  rather than on currency alone.
- **Damage types have counters:** Bloons "may have properties resistant to certain effects, such as
  explosions, ice, or magic, with some being immune to more than one." That is the anti-one-build
  mechanism, and it is applied at the enemy rather than at the tower.
- **Bosses arrive on a schedule:** "once every 20 rounds, starting at round 40."
- **Paragons are the endgame sink:** they "require one of each tier 5 variant of a tower… and will
  sacrifice all other towers of its type." A sink that eats your board is a real decision, not a
  purchase.
- **Freeplay is an annex:** after winning, "the player has the option to exit directly back to the
  home screen, or go into an endless Freeplay mode." The designed ending comes first.
- **CHIMPS is the purity test:** a mode "where most unlockable (and all paid) features are
  restricted and subsequently limits players to focus on the underlying concept of creating the
  optimal tower combinations in each stage."

That last one is the most useful idea in the list and the cheapest to copy: a mode that removes the
meta-progression and asks whether the tower design stands on its own. For a game with a Restore tree
that compounds +0.5% per level forever, that test is not optional — it is the only way to find out
whether the tree is carrying a boring board. **(inference)**

Also worth noting for tone: Ninja Kiwi told press the game needed an "extensive balance and test
period" because of its "immense scale and strategic depth". The largest game in the genre describes
its own balancing as extensive rather than clever.

Their update notes are the better evidence, because they are the studio talking to its own players
after a change has landed. Two excerpts are worth keeping:

On adding a tower at all — the policy, from the 44.0 notes: "We are committed to adding new towers
to the game when we see genuine spaces for unique tower design and gaps in existing tower synergies,
especially in different game modes and Events." A tower is added to fill a gap in the answer space,
not to sell a pack.

On a balance change that went wrong, from 33.1: the paragon limit was raised after feedback, and
then — "We have heard even more clearly from the community that this was a frustrating change, even
for players who didn't push for multiple paragons. We're certainly not happy that our balance-focused
decision has created such concern." A "balance-focused decision" is described as having created
concern, and reverted inside a point release. Balance changes land as feelings; the studio that ships
fastest treats a revert as cheap.
([Steam news, app 960090](https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=960090))

### 6.6 The rule space, and which rules we bought

Teddy Phan's *Tower Defense Game Rules* is a taxonomy rather than an argument, and that is its value:
it lays out the choices most games make without ever deciding they made them
([Game Developer, 2017](https://www.gamedeveloper.com/design/tower-defense-game-rules-part-1-)).

- **What a leak costs.** Two families: the enemy reaching the exit subtracts lives (his Rule 1.1), or
  the enemy attacks a goal object with attack and speed of its own (Rule 1.2). Ours is the first,
  with the addition that bosses take more than one.
- **What flying means.** His Rule 5.3 describes the cheap version: "the Fly tag does not have as much
  sense of movement as the flying units still follow the same route as the infantry units. The only
  difference is that they are only hitted by a number of anti-aircraft Towers." Our flyers ignore the
  maze entirely, which is the expensive version. It costs more pathfinding work and buys a genuinely
  different threat: the player's maze stops being the answer.

That is the useful thing about a taxonomy. It shows that each rule is a purchase with a price, and
that our choices — leak-to-integrity, flyers-over-the-maze, mazing — were bought rather than
inherited. **(inference)**

### 6.7 Readability is a mechanic

Wesley's analysis of visual design in the genre is short and concrete: Kingdom Rush separates enemy
types by silhouette and colour so that flyers are "immediately recognizable", and keeps "the darkest
and lightest values for their enemies, while maintaining a more muted value range on the
backgrounds" ([wesplays](https://www.wesplays.com/blog/from-chaos-to-clarity-visual-hierarchy-in-tower-defense-design)).

For Pointer Defense this is a live risk rather than a general principle. Our board sits on a Windows
95 desktop — beige, grey, and deliberately low-contrast — and our enemies have to be legible against
it at 1:1 with no tooltip, while the pointer effect and the weak-point mark are also competing for
attention. Value separation is the only tool that survives that palette.

The cautionary note comes from an actual postmortem. Will Larson, writing up four days spent
building a tower defense in Processing.js, describes the result as "a full featured although not
particularly fun game"
([lethain.com](https://lethain.com/design-of-processed-tower-defense/)). His economy was already the
familiar one — "Gold per creep goes up with each level (linearly), and creep hp goes up exponentially
with each level" — which is our `valueScale` against our `hpScale` almost exactly. The features were
there. The fun was not, and no amount of features was going to add it.

### 6.8 Three origin stories, and the definition that decides them

Shuohan Chen's 2023 paper on a Unity tower defense opens by claiming the genre is stale — "in recent
years, most tower defense games lack innovation, and the level game play is monotonous. Players are
beginning to get tired of the gameplay of classic tower defense games, and their popularity has begun
to decline" — and proposes the same remedy we chose: import another genre's verb. His are UGC and
RTS; he gives the player deployable, movable soldiers alongside fixed defences
(*Frontiers in Computing and Intelligent Systems*, vol. 6 no. 1, 2023, ISSN 2832-6024; the PDF was
supplied directly and no stable DOI is recorded here rather than guessing one).

On the way there he gives a different origin from Wikipedia's, and the disagreement is instructive.
Chen nominates the 1990 arcade game *Fortress*, because it "finally eliminated the action or shooting
elements… allowing players to set up their own turrets", and then, applying a stricter definition —
build defences, spend resources, stop enemies on a fixed line — concludes that "the TD gameplay that
originated in the map editor of Warcraft III: Reign of Chaos is the true ancestor of tower defense",
with *Element TD* as the exemplar.

Wikipedia instead traces the lineage through Space Invaders' obstructive shields (1978) and Missile
Command's strategic shields (1980), where bases rather than a player character are the thing
defended.

Three answers, and each one is a definition wearing a date:

- **Defended position** gives you Space Invaders, 1978.
- **Defended position plus fixed emplacements** gives you Fortress, 1990.
- **Defended position plus an economy spent on emplacements** gives you Warcraft III's map editor,
  and Element TD before Desktop Tower Defense.

By the third definition — the one that matches how the genre is played now — Desktop Tower Defense is
not the origin at all; it is the point where a mod scene's convention became a standalone product and
found fifteen million players. That is worth knowing when we argue about genre purity: the argument is
usually about which definition the speaker is using, not about the facts. **(inference)**

The paper's own design work is engineering rather than design — scene flow, UGUI components, C#
— and its most transferable detail is the justification for a persistent HUD, which it traces to
military heads-up displays: state that must be read without leaving the field of view. That is the
same argument for our status bar, and it is the argument against putting wave state behind a tab.

## 7. The psychology, and how much of it to believe

### 7.1 What is reasonably established

**Self-determination theory applied to games.** Ryan, Rigby and Przybylski (2006) found that
enjoyment and persistence were predicted by satisfaction of autonomy, competence and relatedness
during play. The factors that served those needs, per the SDT centre's own summary: "having
controls that were easily mastered; feedback that was clear and consistent; choices regarding goals
and strategies; and, opportunities for cooperative social interaction"
([selfdeterminationtheory.org](https://selfdeterminationtheory.org/player-experience-of-needs-satisfaction-pens/)).

For a single-player defense game, relatedness drops out and the other two carry the weight:
**competence** (the player can tell that they are getting better) and **autonomy** (the player
chooses the board, the towers, the order).

**Conditioning explains cadence, not depth.** Jon Radoff's argument against the "games are Skinner
boxes" line is that operant conditioning accounts for reward frequency but not for why anyone stays:

> "Over and over again you read articles online that tell you that games are Skinner Boxes, and that
> if you can just figure out the reward system… they will become addicted and they will play forever
> and ever."

His position is to use it for cadence and nothing else: "Think about the Skinnerian stuff in the
process of maybe reinforcing the pattern and frequency of rewards that tell [players they're] doing
things correctly. But it's fundamentally about these evolved traits that are important to people."
([Game Developer, 2011](https://www.gamedeveloper.com/business/radoff-games-are-not-skinner-boxes))

**Flow.** Challenge tracking skill, with clear goals and immediate feedback. Useful as a description
of a good wave; not a mechanism you can install.

**Goal-gradient, and it does hold up.** Kivetz, Urminsky and Zheng ran field experiments on real
reward programmes rather than lab games: café customers "purchase coffee more frequently the closer
they are to earning a free coffee", and — the striking one — customers given a 12-stamp card with
two stamps already filled "complete the 10 required purchases faster than customers who receive a
'regular' 10-stamp card". Effort tracks the proportion of the distance already covered, and a
stronger gradient predicted better retention
([*Journal of Marketing Research* 43(1), 2006](https://journals.sagepub.com/doi/10.1509/jmkr.43.1.39)).

Note what the stamps actually do: they are a truthful display of progress already earned, presented
so the remaining distance is legible. The same paper's "illusionary goal progress" is the part to
refuse — inventing a head start is manufacturing a feeling rather than showing one. For us the
honest version is free: the Restore tree, the wave counter and the tier ladder can all show distance
covered, and the last two waves before a threshold are where a player is most willing to spend.



### 7.2 What is folklore

**The Zeigarnik effect.** The claim that interrupted tasks are remembered better is repeated
everywhere in game design writing and is weaker than its reputation. MacLeod's 2020 review of the
original dissertations records that the effect "has been difficult to replicate with unselected
participants", and that a methodological objection from 1953 — that incomplete and complete tasks
were not equally learned in the first place — was never fully answered
([Memory & Cognition, 2020](https://link.springer.com/article/10.3758/s13421-020-01033-5)).

We may still show unfinished goals, because a visible checklist is a good interface. We should not
claim it exploits a psychological law.

**"Variable ratio reinforcement is why games are addictive."** The schedule is real; the leap from
pigeons to a tower defense economy is not established by any source here. Treat it as a design
truism, not evidence.

### 7.3 What is predatory

Natasha Dow Schüll's *Addiction by Design* (Princeton, 2012) is the standard account of slot
machines engineered so the player enters a "machine zone" where time and money stop mattering. The
design techniques it documents — near-miss, loss disguised as win, speed without pause, the removal
of any natural stopping point — are the ones to refuse by name.

The literature on dark patterns in games (Zagal, Björk and Lewis, *Dark Patterns in the Design of
Games*, FDG 2013) catalogues the same moves as game mechanics rather than casino mechanics:
grinding, playing by appointment, monetised traps, temporal walls.

Cookie Clicker is the honest warning here. Its author describes it as a treadmill he keeps
extending, and says "I don't think I'm very good with endings." A game with no ending does not need
dark patterns to consume time; it only needs to never conclude.

### 7.4 What a player owns, and what it costs to take it away

Two findings sit under most retention advice in games. Both are weaker than the advice assumes, and
our own rules — the 70% refund, the prestige wipe — are already bets on them, so they belong here
rather than in a footnote.

**Loss aversion has a number, and the number does not survive contact with the literature.** Tversky
and Kahneman put λ at 2.25: a loss weighted a bit over twice an equivalent gain. Brown, Imai,
Vieider and Camerer meta-analysed 607 estimates from 150 articles across economics, psychology and
neuroscience and reported a mean of **λ = 1.955, 95% CI [1.820, 2.102]**, adding that "few
characteristics are substantially correlated with differences in the mean estimates"
(*Journal of Economic Literature* 62(2):485–516, 2024). That is a large mean and almost nothing that
predicts when it will be smaller.

Walasek, Mullett and Stewart fitted cumulative prospect theory to individual choices between mixed
gambles rather than averaging reported coefficients: **λ = 1.31, 95% CI [1.10, 1.53]**, noting
that "much of the data are of poor quality, making it impossible to obtain precise estimates of the
prospect theory's parameters" (*Journal of Economic Psychology* 103:102740, 2024). Zeif and Yechiam
then re-analysed Brown et al.'s own dataset, separating symmetric from asymmetric gains and losses,
and ordered presentation from unordered: for symmetric, unordered designs the estimate was
**λ ≈ 1.07, not significantly above 1.0**, and they conclude "the findings thus suggest that loss
aversion is not a robust phenomenon" (*Journal of Economic Psychology* 107:102801, 2025).

Mrkva, Johnson, Gächter and Herrmann answer that the effect has moderators rather than a death
certificate: across five samples totalling **N = 17,720**, "more domain knowledge and experience were
associated with lower loss aversion", while older consumers were more loss averse across measures
(*Journal of Consumer Psychology* 30(3):407–428, 2020). Gal and Rucker's *The Loss of Loss Aversion*
is the paper that opened the argument (*JCP* 28:497, 2018).

What survives is narrower than the folklore and more useful: **loss framing moves people when the
reference point is clear and the loss is concrete.** That is a claim about presentation, not a
multiplier available for a payout formula.

**Owning something makes it worth more, and digital goods more than physical ones.** Białek, Gao, Yao
and Feldman's pre-registered meta-analysis of the mere ownership effect — 26 samples, N = 3,024 —
gives **g = 0.57 [0.46, 0.69]** (*European Journal of Social Psychology* 53(1):90–107, 2023). Nguyen
and Wang's meta-analysis of 598 observations across 129 articles finds that non-physical goods
produce **significantly larger** seller–buyer valuation gaps than physical ones (*JCP*, 2024) —
towers and upgrades are the non-physical case. The IKEA effect, valuing what you assembled, now has
its own meta-analysis at **d = 0.57 (k = 55, N = 5,454)**, which held "in the face of various
moderators" (Pelled, Demetriades & Walter, *Psychology & Marketing*, 2026).

**Sized against us.** Three places this lands, each with a number from this repo.

1. **The 70% refund.** `sellValue()` returns `floor(tower.spent * 0.7)` and walls return nothing
   (`src/core/towers.ts:763`). Because `spent` includes every upgrade, the haircut applies to the
   whole build rather than the tower's base price. For a player who owns the tower and assembled it,
   that 30% is charged against a price they have already inflated twice over. Rule 3 needs players
   to rebuild; a refund set this way discourages exactly that. The measurement: count sells per run
   and, separately, how many sells are followed by a rebuild on the same board within that run. If
   sells cluster in the first two waves' mistakes and mid-run rebuilding is rare, the refund is too
   low, and the fix is the refund rather than tower prices. **(inference)**

2. **The prestige wipe is the largest forced loss in the game.** `rp = 2.2·sqrt(totalSalvage / 900)`
   is arithmetic; the experience is a board the player built disappearing at wave 50. Our mitigation
   already exists and is the one the literature endorses: **licences and tree nodes are the
   carry-over** — permanent ownership that survives the reset (`docs/PRESTIGE.md`). That is worth
   naming as a principle: the reset takes the run, not the collection. **(inference)**

3. **Losing must be legible, not merely painful.** Zeif and Yechiam's null for unordered symmetric
   designs is a warning about vague losses. Rule 6 and §6.7 already require the status bar to name
   what leaked and when; that requirement is now the mechanism, not a courtesy.

**What the refusal costs.** Rule 10 bans loss-framed retention: streak decay, FOMO windows, "come
back or lose X". The research says the refusal is close to free — the multiplier forgone is smaller
and less reliable than the design literature claims, and it bites only when the loss is made
concrete, which is the move we are declining. The ethical and the mechanical conclusions agree here,
and that convergence is the strongest claim in this section.

---

## 8. Rules this game will hold itself to

Each is written so that failing it is detectable, not so that it sounds good.

1. **No dead unlock.** Every unlock must do something practical within one wave of appearing. The
   community's version — "not technically you can now open the tab" — is the test.
2. **The first ten waves teach by constraint.** Waves 1–10 must be survivable by clicking alone and
   must pay better for clicking than for idling, so the hybrid rule is learned rather than read.
   (Fan's strategic-constraint technique.)
3. **Every tier stays buyable.** After tier N+1 unlocks, a tier-N-only board must still be able to
   clear some wave band. If it cannot, the ladder is a queue and needs the multiplier schedule
   Pecorella describes.
4. **The click must survive the autoclicker test.** If automating the click makes the game better,
   the click is a treadmill. Measured in the harness: income share from clicks should fall with
   overclock level; skill share (weak-point hits, marks) should not.
5. **No timer walls.** Nothing in the game resolves by waiting. Offline progress may exist; "come
   back in sixteen hours" may not.
6. **The run ends by a decision or a named wall.** Defeat must be attributable — the status bar says
   what leaked and when (§4's aftermath phase already does this). A player must never lose without
   knowing which choice did it.
7. **Prestige pays for progress, not for time.** RP is `sqrt(totalSalvageEarned)`; salvage is earned
   by play. A player who leaves the game open earns nothing.
8. **Every threat is legible at 1:1.** Each enemy class must be identifiable by silhouette and value
   alone, against a beige desktop, with no tooltip and no legend. If two classes read alike, the
   board is broken before the balance is.
9. **Every change cites a run.** Balance changes name the metric that motivated them, and the run
   record is the instrument that provides it. A change justified only by argument is a hypothesis,
   not a fix. (Giovannetti's metric server, scaled down to one player's run history.)
10. **Nothing is lost by stopping.** No streak loss, no decay, no FOMO window. The daily challenge is
   an offer, not an obligation (§ doc: DAILY.md).

Rules 5–7 and 10 are the anti-Schüll set: no appointment mechanics, no loss aversion as a retention lever.

---

## 9. Open questions this research raises

Each has a default so it can be answered by silence.

1. **Is the tier ladder worth buying at every rung?** Default: run the harness with a forced
   single-tier build per tower and record which tiers are ever correct. If a tier is never correct,
   change its schedule rather than its damage.
2. **Where should the click's income share land at wave 100?** Default: no lower than 15% of total
   salvage on a competent run, since below that the hybrid rule is decorative.
3. **Does salvage actually quadruple across the prestige band?** Default: verify in the harness; if
   it does not, reduce the RP exponent before touching payouts.
4. **Should the first three waves be click-only by rule?** Default: yes — no towers affordable until
   wave 2, and wave 1 winnable by pointer alone.
5. **Is any purchase below the perceptual floor?** Default: no node may promise less than a ×1.2
   step unless the UI shows the compounded total it contributes to. §12.2's +2% spec points pass
   only because they are shown as a track.
6. **Should there be a no-tree mode?** Default: yes — a challenge mode with the Restore tree and
   cheats disabled, on the BTD6 CHIMPS model. It is the only honest measurement of the tower design.
7. **Does the Help window undermine the tutorial?** Fan's talk implies a game that teaches well
   needs no manual. Default: keep Help as reference, but no wave may *require* reading it.
8. **Is the 70% sell refund right?** Default: instrument sells and rebuilds per run; if fewer than
   one in five sells is followed by a rebuild in the same run, raise the refund before touching
   tower prices (§7.4).
9. **Does the prestige reset read as a loss or a step?** Default: measure how faithfully and how
   fast the player rebuilds their previous tower set in the run after a reset. A faithful rebuild
   within two waves says the reset read as progress; a slow, different board says it read as
   deprivation (§7.4).

---

## 10. Sources

**Incremental**
- Anthony Pecorella, *The Math of Idle Games* I–III (Kongregate / Game Developer, 2016):
  [I](https://www.gamedeveloper.com/design/the-math-of-idle-games-part-i),
  [II](https://www.kongregate.com/en/pages/the-math-of-idle-games-part-ii),
  [III](https://kongregatedev.ghost.io/the-math-of-idle-games-part-iii/) — models:
  [archive.org](https://archive.org/details/idlegameworksheets)
- Anthony Pecorella, *Idle Games: The Mechanics and Monetization of Self-Playing Games*, GDC 2015 —
  transcript read directly: [YouTube](https://www.youtube.com/watch?v=Lu-RjxeDpU8)
- Anthony Giovannetti, *Slay the Spire: Metrics Driven Design and Balance*, GDC 2019 — transcript:
  [YouTube](https://www.youtube.com/watch?v=7rqfbvnO_H0)
- Ninja Kiwi, Bloons TD 6 update notes (44.0, 33.1) via the Steam news API:
  [app 960090](https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=960090)
- Ironhide Game Studio interview: [Game World Observer, 2018](https://gameworldobserver.com/2018/12/06/ironhide-long-fans-love-kingdom-rush-will-continue-working)
- Kivetz, Urminsky & Zheng, *The Goal-Gradient Hypothesis Resurrected*, JMR 43(1), 2006:
  [SAGE](https://journals.sagepub.com/doi/10.1509/jmkr.43.1.39)
- Simon Parkin on Pecorella's GDC 2015 talk, *The rise of games you (mostly) don't play*:
  [Game Developer](https://www.gamedeveloper.com/design/the-rise-of-games-you-mostly-don-t-play)
- Orteil interviewed by Waypoint: [Vice, 2021](https://www.vice.com/en/article/cookie-clicker-wasnt-meant-to-be-fun-why-is-it-so-popular-8-years-later/)
- Frank Lantz, Universal Paperclips: [PCGamesInsider, 2017](https://www.pcgamesinsider.biz/interviews-and-opinion/66271/interview-paperclips-developer/)
- *Shedding light: The making of A Dark Room*: [Pocket Gamer Biz](https://www.pocketgamer.biz/shedding-light-the-making-of-a-dark-room/)
- Pedro Furtado, *Lessons of my first incremental game*: [Game Developer, 2018](https://www.gamedeveloper.com/design/lessons-of-my-first-incremental-game)
- Josh DeWolfe, *The Wide World of Incremental Games*: [Rambling About Games](https://www.ramblingaboutgames.com/blog/incremental-games)
- Eric Guan, *Idle Game Design Principles*: [Substack](https://ericguan.substack.com/p/idle-game-design-principles)
- *Incremental game*: [Wikipedia](https://en.wikipedia.org/wiki/Incremental_game), which points to
  Alharthi, Toups Dugas, Alsaedi, Tanenbaum & Hammer, *The Pleasure of Playing Less: A Study of
  Incremental Games through the Lens of Kittens* (CMU ETC Press, 2018),
  [doi:10.1184/R1/6686957](https://doi.org/10.1184/R1/6686957)
- Adjust, *How to make an idle game*: [adjust.com](https://www.adjust.com/blog/how-to-make-an-idle-game/)
  — vendor analytics, not research. Claims idle games reach "a stickiness rate of up to 18% vs. hyper
  casual's 10.5%"; quoted as an industry figure, not a finding.
- r/incremental_games design thread (Dec 2021), archived:
  [thread](https://www.reddit.com/r/incremental_games/comments/rpo5ap/incremental_game_design_and_best_practices/)

**Tower defense**
- *Tower defense* (history and lineage): [Wikipedia](https://en.wikipedia.org/wiki/Tower_defense)
- *Desktop Tower Defense*: [Wikipedia](https://en.wikipedia.org/wiki/Desktop_Tower_Defense)
- Teddy Phan, *Tower Defense Game Rules (Part 1)*:
  [Game Developer, 2017](https://www.gamedeveloper.com/design/tower-defense-game-rules-part-1-)
- Wesley, *From Chaos to Clarity: Visual Hierarchy in Tower Defense Design*:
  [wesplays.com](https://www.wesplays.com/blog/from-chaos-to-clarity-visual-hierarchy-in-tower-defense-design)
- Shuohan Chen, *Tower Defense Game Design based on Unity3D*, Frontiers in Computing and Intelligent
  Systems 6(1), 2023 — origin claims, the stale-genre diagnosis, and the HUD rationale
- Will Larson, *Design of Processed Tower Defense*:
  [lethain.com](https://lethain.com/design-of-processed-tower-defense/)
- Vlad Ogir, *Demystifying Tower Defence Game Architecture* (implementation, not design):
  [Medium](https://softwarefaster.medium.com/demystifying-tower-defence-game-architecture-a-practical-guide-65d10e48de4a)
- *Tower Defense Design* (a 13-page student GDD on Scribd) — read as a format example, not a source
  of findings: [Scribd](https://www.scribd.com/document/660865435/GDD)
- *Kingdom Rush*: [Wikipedia](https://en.wikipedia.org/wiki/Kingdom_Rush)
- *Bloons TD 6*: [Wikipedia](https://en.wikipedia.org/wiki/Bloons_TD_6)
- George Fan, *How I Got My Mom to Play Through Plants vs. Zombies* (GDC 2012), transcript and
  summary: [Game Industry Library](https://gameindustrylibrary.com/documents/how-i-got-my-mom-to-play-through-plants-vs-zombies)
- Jack James's summary of the same talk: [UX Collective](https://uxdesign.cc/lessons-in-onboarding-from-plants-vs-zombies-d936d58c10c)

**Psychology**
- Ryan, Rigby & Przybylski (2006), PENS: [selfdeterminationtheory.org](https://selfdeterminationtheory.org/player-experience-of-needs-satisfaction-pens/)
- Jon Radoff, *Games Are Not Skinner Boxes*: [Game Developer, 2011](https://www.gamedeveloper.com/business/radoff-games-are-not-skinner-boxes)
- MacLeod (2020), *Zeigarnik and von Restorff*: [Memory & Cognition](https://link.springer.com/article/10.3758/s13421-020-01033-5)
- Natasha Dow Schüll, *Addiction by Design*, Princeton UP, 2012
- Zagal, Björk & Lewis, *Dark Patterns in the Design of Games*, FDG 2013:
  [PDF](https://core.ac.uk/download/pdf/301007767.pdf)
- Ian Bogost on Cow Clicker: [Game Developer](https://www.gamedeveloper.com/game-platforms/gdc-online-ian-bogost-s-troubling-experiences-with)
- Brown, Imai, Vieider & Camerer, *Meta-analysis of Empirical Estimates of Loss Aversion*,
  *Journal of Economic Literature* 62(2):485–516, 2024:
  [AEA](https://pubs.aeaweb.org/doi/pdf/10.1257/jel.20221698)
- Walasek, Mullett & Stewart, *A meta-analysis of loss aversion in risky contexts*,
  *Journal of Economic Psychology* 103:102740, 2024:
  [Warwick](https://wrap.warwick.ac.uk/id/eprint/185745/)
- Zeif & Yechiam, *Loss aversion is not robust: A re-meta-analysis*, *Journal of Economic
  Psychology* 107:102801, 2025:
  [ScienceDirect](https://www.sciencedirect.com/science/article/abs/pii/S0167487025000133)
- Mrkva, Johnson, Gächter & Herrmann, *Moderating Loss Aversion: Loss Aversion Has Moderators, But
  Reports of its Death are Greatly Exaggerated*, *Journal of Consumer Psychology* 30(3):407–428,
  2020: [Bath](https://researchportal.bath.ac.uk/en/publications/moderating-loss-aversion-loss-aversion-has-moderators-but-reports/)
- Gal & Rucker, *The Loss of Loss Aversion: Will It Loom Larger Than Its Gain?*, *Journal of
  Consumer Psychology* 28:497, 2018: [Wiley](https://myscp.onlinelibrary.wiley.com/doi/10.1002/jcpy.1047)
- Białek, Gao, Yao & Feldman, *Owning leads to valuing: Meta-analysis of the mere ownership
  effect*, *European Journal of Social Psychology* 53(1):90–107, 2023:
  [Lingnan](https://scholars.ln.edu.hk/en/publications/owning-leads-to-valuing-metaanalysis-of-the-mere-ownership-effect/)
- Nguyen & Wang, *The influence of non-physicality of goods on disparities in seller–buyer
  valuations: A meta-analysis*, *Journal of Consumer Psychology*, 2024:
  [Wiley](https://myscp.onlinelibrary.wiley.com/doi/10.1002/jcpy.1367)
- Pelled, Demetriades & Walter, *Labor Leads to Love, Right? A Meta-Analysis of the IKEA Effect*,
  *Psychology & Marketing*, 2026: [Wiley](https://onlinelibrary.wiley.com/doi/abs/10.1002/mar.70064)

---

## Appendix: sources supplied but not retrievable

Two YouTube talks were also attempted and blocked by the transcript service: *The Psychology of Idle
Games* (`QXXLbS6yklQ`) and a four-part *Game Design Principles — Tower Defense* series
(`DL4tiI53IW4`, `g8zXctCVe0M`). Two other talks — Pecorella's GDC 2015 and Giovannetti's GDC 2019 —
were transcribed in full and are quoted above, so the video gap is partly closed rather than open.

Two web URLs were given for this pass and could not be read from this network:

- `allbitsequal.medium.com/taking-games-apart-how-to-design-a-simple-idle-clicker-6ca196ef90d6` —
  Cloudflare blocks the request, and the only Wayback capture is client-rendered and yields no text.
- `forum.btwce.com/viewtopic.php?t=9033` — Cloudflare verification, and no archive exists.

They are listed here rather than silently dropped. If either matters, the text needs to come through
a browser session that can pass the challenge, or be pasted in.
