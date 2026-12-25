# party-on

## Start locally

- Use Node.js 22+. Install with `npm ci --omit=dev --ignore-scripts` and run `npm start`. Open one GM tab at http://127.0.0.1:4286/ . Verify a running local instance before restarting. Never print room credentials or store an invite in a screenshot.
- Use the same trusted Wi-Fi. Do not deploy, set up cloud billing, expose ports to the internet or upload media for local installation. A new party uses its own host process and QR.
- Keep the default game A 歌 B 调 2.0. Do not autoplay at page load. Players opt in to headphone audio using Ready. When the song library is missing, show recovery instructions. Only isolated test rooms may use simulated playback.
- Keep the automatic import and Songbook defaults aligned at 30 seconds. Round decimal cue differences to milliseconds before validating the lower bound. Preserve existing clips and manual choices up to 60 seconds.
- The tracked starter pack is rendered from source editions documented in starter/README.md. Imported media is private under media/. Preserve inventory metadata when adding fallback tracks. Never publish personal recordings, synced lyrics, credentials, private invitations or local QA captures.
- Run compilation setup only on local host startup, never on install, in online rooms or on a player request. Validate the local audio and timing index together before publishing all clips. Partial libraries can silently mix in starter tracks. Preserve nonempty media directories and keep imports, songbooks and staging files out of Git. Run `node --test tests/compilation.test.cjs` for this path.

## Verify a change

- Use `npm ci`, then `npm test` and `npm run check` serially. The browser scripts require Chrome or a local Chromium build configured via BROWSER_PATH. Test servers listen on 127.0.0.1 only.
- Run `npm run check:media` with a real AAC-capable browser to verify playback. Use PHONES=14 for full-room relay testing. Keep age-independent nickname limits separate from the participant cap.
- Directions shared by two artists are independent holds. Every driver needs a valid spawn, and a cake controller contributes at most 1/N of total thrust. Preserve partial-turn scores and protect private clues from spectators.
- In the two-scene game, submitting a line or vote changes just that player's card. Broadcast to everyone on phase, deadline and roster changes. Sending every private card for every new vote can exceed the per-second room limit at fourteen players.

## Team scoring

- Keep all seven games' in-game scores separate from the team stars. One completed session awards its winner one whole star. Ties award zero to both teams. Replaying uses a fresh session ID. In the relay, one question per team completes a round. The optional second round adds to the same session.
- Require an explicit GM choice of red, blue or neither for early finishes. Preserve the actual score, automatic result and GM decision separately. A judged red turn can be worth zero and still needs a resumable draft. An untouched game must never earn a star.
- Keep the GM controls stable. Use `#record` to end a session, `#manual` to edit totals, `#saveManual` to keep playing and `#settleManual` to finish after editing. Phone votes and timers can change the score while the editor is open. Check for newer results before saving edits.
- Keep personal stars and legacy points separate from team totals. Preserve legacy history on clear. Undo must restore the same ID to editable drafts without private relay data. A repeated click or refresh must never award twice. Run `node --test tests/scorebook.test.cjs` and verify undo, correction and re-entry in the GM browser.
