---
layout: default
title: Today's top picks
nav_order: 7
---

# Today's top picks
{: .no_toc }

Each programme airing now gets a score:

| Signal | Effect |
|---|---|
| On a favourite channel | +4 |
| The channel you last watched | +1.5 |
| Started in the last 12 minutes | +2 |
| Less than 8 minutes left | -3 |
| 80 minutes or longer (a film) | +1 |
| Has a description | +1 |
| News outside the 5pm to 8pm bulletins | -1.5 |
| Kids' programmes late at night | -2 |
| Entertainment in the evening | +0.5 |

Ties go to the lower channel number, repeated titles collapse to one, and the top four are shown first. They are followed by your next unfinished episode and the newest films. The logic is in [`src/lib/picks.ts`](https://github.com/Nikorag/OrbitTV/blob/main/src/lib/picks.ts) and is unit tested.
