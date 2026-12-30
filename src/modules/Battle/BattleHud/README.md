# Battle HUD

Styles the DOM-based in-battle HUD overlay without affecting WebGL (`batchedUI`) elements or gameplay frame pacing (zero `backdrop-filter` passes during active combat):

- Compact, neutral high-contrast `UserInfo` pill in top-left (prevents `--severitium-main-color` bleed and `TopPanel.css` hover flash, clears the WebGL minimap)
- Unified obsidian styling for top-right `[F11]`, `[P]`, `[TAB]`, and PRO-battle copy-password controls
- Obsidian telemetry pill for `FPS` / `Ping` preserving native threshold colors
- High-contrast obsidian event banners (`BattleMessages`) and tutorial captions
