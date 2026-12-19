# Check-in Heatmap

[简体中文](README.md)

Check in daily on several items. Each cell's shade comes from the **streak** and from **how densely the last 7 days were checked in**: the longer the run and the busier the days around it, the deeper the color.

Add, rename and delete items, each with a color of its own — or pick any color from the system picker. Set a weekly or monthly check-in goal on any item, with pass and great tiers.

One check-in per item per day, and tapping again takes it back. Any day the calendar can reach back to can be made up.

![Desktop: the calendar with the tallies underneath](docs/desktop-calendar.jpg)

## What sets it apart

- **The shade means something**: a weighted mix of the streak and the last 7 days' density, in 5 levels. Each cell's digit picks black or white for itself, so it stays readable in both light and dark themes.
- **Week, month and year views**: step through week by week or month by month, or switch to a year view for the whole picture — tap a month to enlarge it. Jump straight to any date too.
- **Optional check-in goals**: set a "days per week" or "days per month" target on an item, with a pass line and an optional great line. The calendar shows a progress bar and a pace hint (ahead/on pace/a little behind), marks the weeks or months that reached goal, and tracks a streak of goals in a row. Leave it unset and it's still a plain daily streak.
- **All management lives in one menu at the top left**: switch item, recolor, rename, delete, create, set a goal — the page itself is only ever a calendar.
- **Deleted items come back**: deletes are soft, restorable in the plugin's settings for 7 days.
- **No squeezing on phone or desktop**: on a narrow screen the month arrows drop to their own line instead of squeezing the item name or overlapping the grid.
- **Follows the NextTodo theme**: contrast is tuned for light, dark, and the translucent glass theme.

## Screens

### Desktop

The item name at the top left is a button; it opens the management menu: switch item, recolor, rename, delete, create, set a goal. The menu floats over the calendar and closes on an outside click or Escape.

![Desktop: the item menu open, with the item list, colors, rename and delete](docs/desktop-menu.jpg)

### Year view and check-in goals

The year view shows the whole year at a glance — a month that reached its goal gets an outline, a great month an extra star. Tap a month to enlarge it.

![Phone: year view, dark theme, November and December outlined as reached](docs/phone-year.png)

Once an item has a goal, a progress bar sits above the calendar: how many days this period, how many to go, and whether the pace is ahead or a little behind.

![Phone: goal progress bar and pace hint in the week view, dark theme](docs/phone-goal.png)


### Phone

The layout is the same on a phone — still seven to a row; cells are a little taller on touch screens so they are easier to hit.

![Phone: the calendar, shading showing how strong each day was](docs/phone-heatmap-1.jpg)

Recolor it and the same calendar takes a whole new set of shades:

![Phone: the calendar after a color change](docs/phone-heatmap-2.jpg)

The menu opens from the top left on a phone too. The six dots are 5 preset colors plus one custom picker:

![Phone: the color menu open](docs/phone-menu.jpg)

## Using it

1. Tap the item name at the top left, choose "+ New item", and name it.
2. Tap today on the calendar to check in; tap again to take it back.
3. To make up a day, tap any past day in the month.
4. Recolor, rename and delete all live in the same menu.
5. To set a goal, tap the target icon in the menu, choose weekly or monthly, and fill in the pass line (the great line is optional).

Under the calendar are the days checked in this month and the current streak. In the footer, the left side is the month's completion rate, and "Less ▢▢▢▢▢ More" on the right is that item's five shades. An item with a goal gets an extra progress bar above the calendar, showing where it stands in the running period and its pace.

Switch between week, month and year views with the control at the top. In the year view, tap a month to enlarge it, and "Back to year" to return. The jump panel takes a typed date, or "Back to today" to return to now. While looking at another month, tapping the month label jumps back to this one. Dates in the future can't be reached.

The panel at the top of Next carries one pill per item, where a single tap checks in today — an item with a goal shows a small progress figure on its pill too.

## How the shade is worked out

```
score = 0.6 × (1 − e^(−streak/7)) + 0.4 × weighted share of the past 7 days checked in
```

Only that day and earlier count, so a later check-in never changes an old cell. The score falls into five levels:

| Score | Level |
| --- | --- |
| 0 | not checked in |
| (0, 0.25) | 1 |
| [0.25, 0.5) | 2 |
| [0.5, 0.75) | 3 |
| [0.75, 1] | 4 |

The formula is in `src/intensity.ts`, with unit tests over it.

## Development

Needs Node.js 22.12 or later.

```sh
npm install
npm run build   # builds dist/plugin.zip
npm run dev     # hot reload with NextTodo's developer mode
npm run check   # checks the package
npm test        # runs the unit tests
```

`npm run check -- --strict` holds the package to the community listing's standard, where a rule broken is a failure too.

## License

MIT
