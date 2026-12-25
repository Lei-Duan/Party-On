# party-on

## Start locally

- Use Node.js 22+. Install with `npm ci --omit=dev --ignore-scripts` and run `npm start`. Open one GM tab at http://127.0.0.1:4286/ . Verify a running local instance before restarting. Never print room credentials or store an invite in a screenshot.
- Use the same trusted Wi-Fi. Do not deploy, set up cloud billing, expose ports to the internet or upload media for local installation. A new party uses its own host process and QR.
- Keep the default game A 歌 B 调 2.0. Do not autoplay at page load. Players opt in to headphone audio using Ready. When the song library is missing, show recovery instructions. Only isolated test rooms may use simulated playback.
- The tracked starter pack is rendered from source editions documented in starter/README.md. Imported media is private under media/. Preserve inventory metadata when adding fallback tracks. Never publish personal recordings, synced lyrics, credentials, private invitations or local QA captures.

## Verify a change

- Use `npm ci`, then `npm test` and `npm run check` serially. The browser scripts require Chrome or a local Chromium build configured via BROWSER_PATH. Test servers listen on 127.0.0.1 only.
- Run `npm run check:media` with a real AAC-capable browser to verify playback. Use PHONES=14 for full-room relay testing. Keep age-independent nickname limits separate from the participant cap.
- Directions shared by two artists are independent holds. Every driver needs a valid spawn, and a cake controller contributes at most 1/N of total thrust. Preserve partial-turn scores and protect private clues from spectators.
- In the two-scene game, submitting a line or vote changes just that player's card. Broadcast to everyone on phase, deadline and roster changes. Sending every private card for every new vote can exceed the per-second room limit at fourteen players.
