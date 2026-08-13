# Manual validation checklist (Colonist Enhancer Plus)

Run these in a real Chrome/Firefox session with the unpacked extension loaded.

## Base game

1. **Log attachment** — Open a room; popup status should show `Log: attached` after a few seconds.
2. **Dice** — Enable “Balanced Dice Odds”; each `rolled` line with two dice images should update the panel; `Cards left in deck` decreases; after many rolls, deck reshuffles when remaining &lt; 12 (watch counter jump back toward 36).
3. **Resources** — Enable “Resource Tracker”; `got` / `discarded` / `built` / `bought` (dev card icon) should move bank + player ranges; UI total badge should match the in-game hand count when possible.
4. **Steals** — `You stole … from Name`, `Name stole … from you`, and two-name steals update ranges; hidden steal widens unknown ranges.
5. **Trades** — Player trade and bank/port trade adjust both sides (spot-check vs log).
6. **Monopoly** — Line with `from all` / `all players` adjusts that resource across players + actor.

## Cities & Knights

7. **Commodities** — `Coin` / `Paper` / `Cloth` images in the log update the second resource row (bank 12 cap).

## Fullscreen

8. **Side bands** — Enable fullscreen; left/right ad strips hidden; canvas should grow without horizontal stretch (buffer matches display).
9. **Toggle off** — Layout returns; no permanent `innerWidth` drift.
10. **SPA** — Navigate lobby → game; fullscreen still applies; ads stay hidden.

## Chat

11. **Hide chat** — Log area expands; toggle restores.

## Popup

12. **Name override** — Set “Your player name” to your in-game name; `You`/`you` log lines resolve to you.
13. **Reset card counts** / **Reset dice deck** / **Full reset** — Each updates the overlay accordingly.
