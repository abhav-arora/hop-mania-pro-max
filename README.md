# Hop Mania Pro Max

A local, offline crossing game. Choose one of six animals, time your hops through prank traffic, and use logs to cross the river.

**[Download the playable ZIP](downloads/hop-mania-pro-max-v1.2.0.zip)** using GitHub’s **Download raw file** button. Extract it and double-click **Hop Mania Pro Max.html**. The file contains the entire game and works offline in a desktop browser.

## The course

The opening three levels repeat on every retry. Market Mile opens with a five-lane road. Switchback follows with six lanes of traffic and six channels of water. The Interchange stretches both crossings to seven. From row 53, Endless generates new four- to eight-lane crossings for each run. Cars ease on and off the accelerator. Watch the next two lanes before committing and back up if the gap closes.

## Wide rivers

Watch which way each channel flows. Ride a log toward the middle, then hop onto a log travelling the other way when the two overlap. Solid logs keep floating. Split, weathered logs start a timer when you board and sink after about 2.4 seconds. Jump off early or use Swim to cross open water.

![A frog at a six-channel river. Arrows mark the currents, and cracked bark identifies the weak logs.](media/wide-river.png)

## Controls

| Action | Key | Unlock |
| --- | --- | --- |
| Hop forward or backward | W / S or ↑ / ↓ | Start |
| Swim for 4 seconds | E | 8 crossings |
| Sprint | Shift | 15 crossings |
| Web swing to a meadow | Space | 35 crossings |
| Pause / resume | P or Esc | Start |
| Fullscreen | F | Start |

Powers reset after a wipeout. The game saves your personal best, animal, and sound preference in the browser. Sonic cars, reversing traffic, swerving drivers and trick currents appear in both the preset and endless sections. The four biomes change every 25 crossings.

## Build from source

The active game is in `source-browser/`. Open its `index.html` to play the editable version. Run `node tests.cjs` and `node build.cjs` in that directory to test it and generate a single offline HTML file.

To regenerate the downloadable ZIP and the HTML at the repository root, run `python package.py` from the root with Node.js and Python 3 available. The original Windows prototype source is archived in `legacy/windows-prototype/`.
