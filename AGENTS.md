# party-on

## Start locally

- Use Node.js 22+. Install with `npm ci --omit=dev --ignore-scripts` and run `npm start`. Open one GM tab at http://127.0.0.1:4286/ . Verify a running local instance before restarting. Never print room credentials or store an invite in a screenshot.
- Use the same trusted Wi-Fi. Do not deploy, set up cloud billing, expose ports to the internet or upload media for local installation. A new party uses its own host process and QR.
- Keep the default game A 歌 B 调 2.0. Do not autoplay at page load. Players opt in to headphone audio using Ready. When the song library is missing, show recovery instructions. Only isolated test rooms may use simulated playback.
- Keep the automatic import and Songbook defaults aligned at 30 seconds. Round decimal cue differences to milliseconds before validating the lower bound. Preserve existing clips and manual choices up to 60 seconds.
- The song catalog contains 94 titles. Keep their stable IDs when updating the list. Only playable local clips count as ready. Never mix in another library or simulate playback in a live room. Personal audio, synchronized lyrics, credentials and captures stay outside Git.
- Keep host startup independent of import tools. Play pre-cut clips from the local library, and keep source files and temporary indexes outside the repository. Verify the current library counts before describing a release in the README.

## Verify a change

- Use `npm ci`, then `npm test` and `npm run check` serially. The browser scripts require Chrome or a local Chromium build configured via BROWSER_PATH. Test servers listen on 127.0.0.1 only.
- Run `npm run check:media` with a real AAC-capable browser to verify playback. Use PHONES=14 for full-room relay testing. Keep age-independent nickname limits separate from the participant cap.
- Directions shared by two artists are independent holds. Every driver needs a valid spawn, and a cake controller contributes at most 1/N of total thrust. Preserve partial-turn scores and protect private clues from spectators.
- In the two-scene game, submitting a line or vote changes just that player's card. Broadcast to everyone on phase, deadline and roster changes. Sending every private card for every new vote can exceed the per-second room limit at fourteen players.

## First-run regression checks

- Lobby connection and non-music games cannot depend on a successful catalog read. The relay retries on entry. A zero-byte file must never receive a playback ticket. Test the manual editor CSV over HTTP, including a guest denial.
- On a dropped phone socket, keep an unfinished two-scene answer in memory only for the same authenticated seat, game epoch and prompt. Discard on submission, seat changes and new prompts. A full page reload intentionally clears unsent text. Cover the actual writer's connection in `tests/wire.cjs`.
- Both cake teams race the same selected level. Rebuild separate tracks from that selection on retries, and advance the shared index just once per round.
- Check the full bounds of cake and pen controls at 568 × 320 in landscape. A direction button or joystick can be partly unreachable even if the page has no horizontal overflow.

## Team scoring

- Keep all seven games' in-game scores separate from the team stars. One completed session awards its winner one whole star. Ties award zero to both teams. Replaying uses a fresh session ID. In the relay, one question per team completes a round. The optional second round adds to the same session.
- Require an explicit GM choice of red, blue or neither for early finishes. Preserve the actual score, automatic result and GM decision separately. A judged red turn can be worth zero and still needs a resumable draft. An untouched game must never earn a star.
- Keep the GM controls stable. Use `#record` to end a session, `#manual` to edit totals, `#saveManual` to keep playing and `#settleManual` to finish after editing. Phone votes and timers can change the score while the editor is open. Check for newer results before saving edits.
- Keep personal stars and legacy points separate from team totals. Preserve legacy history on clear. Undo must restore the same ID to editable drafts without private relay data. A repeated click or refresh must never award twice. Run `node --test tests/scorebook.test.cjs` and verify undo, correction and re-entry in the GM browser.
