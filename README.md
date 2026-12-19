# Connections

A standalone, dependency-free recreation of the four-by-four word game in the screenshot. The original board is included, and your progress is saved in your browser.

## Run locally

```sh
cd ~/git/connections
python3 -m http.server 4173 --bind 127.0.0.1
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). Pick four words that share a connection, then press **Submit**. If exactly three belong to the same group, you'll see **One away!** You have four mistakes to find all four groups. Shuffle reorders the remaining words without changing your selections.

Use Tab or the arrow keys to navigate word tiles, Enter or Space to select, and Escape to clear your selection.

## Test

```sh
node --test
```
