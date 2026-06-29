# มังกรไพ่นกกระจอก — Mahjong Thai · 10,000 Ways

A self-contained HTML5 mahjong-themed slot game (cascading "ways" mechanic with
a growing win multiplier, free spins, and a buy-feature). Thai/Chinese temple
theme with AutoSprite-generated art.

## Run

It's a static site. Serve the folder with any static server, e.g.:

```bash
node serve.mjs 8781   # if using the bundled server from the parent hub
# or
npx serve .
```

Then open `index.html` (the game is fully inline — HTML + CSS + JS in one file).

## Files

- `index.html` — the whole game (inline styles + script).
- `assets/` — painted art (background, banner, buttons, symbols, win screens).
- `game.js`, `style.css` — earlier standalone copies (not loaded by index.html).

> Demo / for entertainment only — not real money.
