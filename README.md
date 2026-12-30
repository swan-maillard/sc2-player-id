# StarCraft II player identification

From a class competition at INSA Lyon: given only the keystrokes of one StarCraft II game, say which of 200 players played it. Here you do it by hand. An unknown game is on top, one of six players below, each drawn as a line that jumps from key to key during the first minute. Name the player, or press your own keys for a minute and see who you play like.

Live page: https://swan-maillard.github.io/sc2-player-id/

## The project

Data mining course, 5th year at INSA Lyon, January and February 2025. We were two, Benjamin Maison and me. Code: https://github.com/swan-maillard/INSA-5A-DataMining

Our best model, a random forest on these 48 features, named the right player for 94.4% of a held-out 20% of the training games.

## What this demo shows

- Two games side by side: the first minute as a line over the ten hotkeys, then the 15 rates of each phase (first minute, 1 to 6 minutes, 6 to 25 minutes), computed with the notebook's feature code rewritten in TypeScript.
- A model's answer, shown after yours. It compares the game with each player's average over the 45 rates, weighted by the importances of our random forest. The race is left out, it would give too much away.
- Your own keys, a log you paste, or the real openings the notebooks printed.
- The real results: the importances of the rf v1 forest and the seven models' scores on 200 real players.

## Differences with the school version

- The dataset was on Kaggle behind the class competition and isn't public, so the six players and their games are invented (`src/roster.ts`), in the competition's format, and the forest itself doesn't run here. `src/match.ts` is a much simpler stand-in. The only real logs are the first 8 to 13 tokens of the games the notebooks printed, plus the example on the competition's data page.
- The notebook kept the importance plots but not the numbers, so `scripts/importance_from_plots.py` reads the bars back from the PNGs in the notebook. They're good to about ±0.0001.
- Model accuracies are copied from the notebooks' printed output.

## Run it

```
npm install
npm run dev
npm test
```

The tests also check that the stand-in names the right invented player on games it hasn't seen. They check that the TypeScript gives the same windows and the same 45 rates as the notebook's own Python on the same inputs. To regenerate the reference values, point `scripts/notebook_reference.py` at `ml/notebook-rf-v1.ipynb` from the project repo: it runs the notebook's functions unchanged.
