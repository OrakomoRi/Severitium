# :sparkles: Holidays

Modular holiday decoration engine for Severitium (`_easter-eggs/Holidays`).

## Architecture

- **Date windows:** `src/utils/_getPeriod.js` (`HOLIDAY_PERIODS`, `_getHolidays()`, `_isHoliday()`). Base seasons stay untouched so `Entrance/<Season>.webp` never breaks.
- **External SVG assets:** `src/assets/images/svg/holidays/<holiday>/*.svg` — compact single-line SVGs (no root `width`/`height`, no `%` in gradients, no trailing newline) compiled by `scripts/build-icons/build-icons.cjs` into `--severitium-holidays-<holiday>-<name>-icon` CSS variables.
- **Engine:** `Holidays.js` + `Holidays.css` — holiday-agnostic mounting (`garland`, `corner`, `pendant`), session-stable non-repeating asset selection, instant `ThemeSettings` toggle reaction (`severitium:holiday-decor-change`), and reduced-motion safety.
- **Presets:** `presets/<holiday>.js` + `presets/<holiday>.css` — declarative slot bindings and holiday-specific CSS animations.

## Adding a new holiday (e.g. Valentine, March 8, Easter)

1. Add its date window in `src/utils/_getPeriod.js` (`HOLIDAY_PERIODS`).
2. Add optimized `.svg` files to `src/assets/images/svg/holidays/<name>/`.
3. Add `presets/<name>.js` + `presets/<name>.css` and register the preset in `Holidays.js` (`PRESETS`).

## Testing any holiday out of season

```js
localStorage.setItem('SeveritiumHolidayOverride', 'NewYear');
window.dispatchEvent(new CustomEvent('severitium:holiday-decor-change'));
```
