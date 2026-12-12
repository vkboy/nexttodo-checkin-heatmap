# Check-in Heatmap

[简体中文](README.md)

Check in daily on several items. The heatmap is shaded by the streak and by how densely the last 7 days were checked in.
Add, rename and delete items, each with a color of its own.
One check-in per item a day, tap again to take it back; the last 7 days can be made up.
Choose which items the heatmap shows, separately or combined.

## How the shade is worked out

`score = 0.6 × (1 − e^(−streak/7)) + 0.4 × weighted share of the past 7 days checked in`. Only that day and earlier count, so later check-ins never change an old cell. Shown in 5 levels.
