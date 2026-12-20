# Connections

A standalone, dependency-free recreation of the four-by-four word game in the screenshot. The original board is included, and your progress is saved in your browser.

Play at [daltonlim.github.io/connections](https://daltonlim.github.io/connections/). The home page opens today's puzzle in your local time zone. Choose a **Puzzle date** and click **Load**, or use the arrows beside the date picker to move one day at a time. The heading shows which puzzle is loaded. Upcoming dates work if the official endpoint has a puzzle for them. Each date has its own saved progress and shareable link.

## Run locally

```sh
cd ~/git/connections
node scripts/prepare-puzzles.mjs
python3 -m http.server 4173 --bind 127.0.0.1
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). Pick four words that share a connection, then press **Submit**. If exactly three belong to the same group, you'll see **One away!** After four mistakes, choose **Unlimited Retries** to keep your solved groups and continue, or **Show Answers** to reveal the remaining groups. Shuffle reorders the remaining words without changing your selections.

Use Tab or the arrow keys to navigate word tiles, Enter or Space to select, and Escape to clear your selection.

The archive starts on June 12, 2023. The Pages workflow refreshes it daily using the [Connections Answers archive](https://github.com/Eyefyre/NYT-Connections-Answers) and the official New York Times puzzle JSON for gaps and image puzzles. If a date is missing from the deployed archive, the browser requests that date's official puzzle via Hexlet's AllOrigins relay because the NYT endpoint does not allow cross-origin browser reads from GitHub Pages. The request sends only the public puzzle URL, without credentials or saved progress. If the requested puzzle can't load on startup, the bundled screenshot puzzle is available to play.

## Test

```sh
node --test
```
