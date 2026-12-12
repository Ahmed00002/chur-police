# Chor Police 3D

Multiplayer 3D version of the childhood paper-chit game (5-10 players). Node 22 + Express 5 + Socket.io server, React + React Three Fiber client built with Vite. The owner (Numan) writes in Banglish; reply in Banglish. UI text is Bangla.

## Commands

    npm install --include=dev   # devDependencies are needed for the build
    npm run dev                 # server + vite, http://localhost:5173
    npm test                    # node --test, must stay green (28 tests)
    npm run voices              # after changing a narrator mp3 (n-*.mp3)
    npm run build && npm start  # production, serves dist/ on PORT (default 3001)

## How the game works

- Roles: chur 0, police 500, daroga 1200, dakait 800, citizen 1000. Extra players are citizens. Wrong guess: chur gets 500, police 0.
- Reveal order: daroga, citizens, police. Chur and dakait never reveal.
- Nobody acts while Montu Bhai talks, and he never talks over himself. The server holds every action (`hold`, error `WAIT`, clients see `waitMs`): chits stay shut until "chit tolo" ends (`pickIntroMs`), nobody stands up while a step is called (`revealIntroMs`) or during the last person's moment (`revealGapMs`), the police can't catch anyone until their line ends (`guessIntroMs`). These come from the recordings' lengths in `shared/voices.js`. The step timer, police seconds and public result (`resultMs` null = scene + score line + countdown, from `shared/scene.js`) start after the waits. Client side, `say()` in story.js queues lines so each is heard to the end; `then` runs what follows a line; the result scene starts only after the current line.
- Two modes: public match (5 players, 5 rounds, bots walk into the queue one by one by name while people wait and fill the rest after 15 s; one seat always stays free for a person; no host) and private room (5-10 players, host, unlimited rounds, no bots).
- Constants live in `shared/rules.js`; timers in `server/room.js` (TIMINGS).
- While waiting, players can: shout (`shout`: 🙅 notme, 😂 laugh, 🤫 whisper, 😗 whistle, 👉 point at someone; anyone, the thief too, 1.2 s cooldown; relayed to the room as the `room:shout` event, never part of the state); goenda (`goenda:hunch`: daroga and citizens secretly name a suspect once in the police's turn; a right hunch is a ⭐ in `stars`, points unchanged; hunches are hidden until `result.hunches`); jera (`police:ask` / `jera:reply`: the police question each suspect once, the suspect picks one of three joke answers or one is picked for them after `jeraAnswerMs`; the police's clock stops and nobody can be caught until the answer has been heard). Words are in `shared/fun.js`. Bots do all of these using only their own role.
- Chit chhinai: after "chit tolo" the chits are thrown up and flutter down round the yard (Chits.jsx); grab one, even in the air.

## Rules that must not break

- The server decides everything. Clients only send intents; hidden roles are never sent to other clients (`Room.view`).
- `isBot` is never sent to a client. Bots have human names (`server/bots.js`) and must never read hidden roles.
- Public matches are never reachable by room code (`room:join` answers NO_ROOM).
- Run `npm test` after any server change. Add a test for any new rule.

## Layout

- `server/` room.js (game state machine), matchmaker.js (queue), bots.js, app.js (Socket.io events, rate limit), game.js (roles/points).
- `client/src/store.js` socket + zustand state; `show.js` the comedy scene timeline; `sound.js` audio.
- `client/src/director.js` Montu Bhai's script (see "Chor Police Moja-r Script.md"): watches room and queue, cues narrator lines, bubbles, gestures, camera holds, sounds and the random event of each round (ma-er daak, load-shedding, murgi). `story.js` holds that state. Narrator and bubble text live in `text.js` (`SAY`, `BUBBLE`).
- `client/src/scene/` 3D: Character.jsx (pira, face, crown, torch, sunglasses, arm poses), fabric.js (cloth patterns in the shader; the model has no UVs), Effects.jsx (comic words, bubbles), Life.jsx (hens, goat, cat, kite, squabbling kids, torch, fireworks), LobbyStage.jsx (main screen), Scene.jsx (modes), Camera.jsx (the camera: no cuts; it travels round the yard's middle on critically damped springs, never across or over it, at most `MAX_SPEED` m/s, never looking down steeper than `MAX_PITCH`; tune calmness per shot in `SMOOTH`), Yard.jsx (dusk sky), textures.js (canvas textures, also used as bump maps).
- `client/src/ui/` Home.jsx (main screen), Searching.jsx (card over the gathering yard), Hud.jsx (in-game UI), Narrator.jsx (subtitle).
- `client/public/models/` CC0 models (credits in CREDITS.txt); `client/public/sounds/` mp3 clips.

## Result scene (show.js)

After the police guess, `buildShow` makes a timeline: arrest (police run to the suspect, handcuffs, "tuii chor!") then either caught (cheer, mob beats the thief) or escaped (thief runs off, police gets beaten). Everything is a function of time since the result arrived: `actorAt` (position and animation), `shotAt` (camera), `sounds`, `speech`, `hits`. To change timing edit `sceneMarks` in `shared/scene.js` (shared with the server). The police stay beside the one they arrested in both outcomes. The scene plays once; after a reload it is skipped.

## Animation notes

- The model's `Sitting` clip sits down and stands up again; it is held still at 2 s (`SEATED_AT`), otherwise everyone stood up every 8 s.
- The mixer only writes a bone when its animated value changes, so Character.jsx restores the clean rotation of every hand-posed bone (head nod, arm and leg poses) before each mixer update; without this, poses pile up and heads spin.
- Never add or remove lights during play (it recompiles every material and freezes the game for seconds); turn them down instead, like the police torch.

## Sounds

Clips are mp3 files in `client/public/sounds/`, loaded by name in the `CLIPS` list in `client/src/sound.js`. To add one: put the file in that folder, add its name to `CLIPS`, then schedule it in `show.js` (`sounds`: `{ t, clip, from, len, gain }`; `from` skips leading silence, `len` cuts the end). Original file names the owner supplied map to the short names like this: abe-sale, punch_u4LmMsr -> punch, punch-gaming-sound-effect-hd_RzlG1GE -> punch-heavy, slap-sound-effect-funny-memes -> slap, wrong-answer-sound-effect -> wrong, sudden-suspense-sound-effect -> suspense, matlab-wo-alag-hi-level-ka-banda-tha -> alag-level, 1-108 -> escape, are-baap-re-yaad-aya -> are-baap-re, kids-saying-yay-sound-effect_3 -> yay, cartoonslip -> stand-up, amar-vul-hoyeche-khoma-kore-den -> maaf, fading-scream -> scream, shocked-sound-effect -> shocked, laughing-dog-meme -> laugh. griberaa-bhaalo-aacho -> griberaa ("gorib-era bhalo acho", everyone has arrived), eh-eh-ehhhh -> eh-eh (last 5 s of the police), fahhh_KcgAXfs -> fahhh (end of a wrong guess; quiet recording, played at gain 2.5), rag-korla_OrOUt0d -> rag-korla (during the beating). Not used: raja-gujjar (raja.mp3, contains Hindi swearing), cringe-sus (sus.mp3), hihu, maaf-koira-dilam. From myinstants.com (BD page): among-us role reveal -> role-reveal (I picked my chit), vine boom -> vine-boom ("tuii chor!", police stands up), metal gear alert -> alert (police's turn starts), HUH cat -> huh (wrong arrest), pakhi ami bhalo nei -> pakhi (last place), anime wow -> wow (champion), Dipjol assalamualaikum -> assalamualaikum (daroga stands up), ei tomra kemon aso -> kemon-aso (entering the yard), বলেন কি -> bolen-ki ("ami na sir!"), chicken on tree screaming -> murgi-scream (murgi event). maaf.mp3 ("amar vul hoyeche, khoma kore den") is 7 s long; only its first 3 s are played, and only by the police when the guess was wrong. bicharDilam.mp3 ("Allah, tomar kache bichar dilam", 6.8 s) is the thief's line from the ground when caught.
Montu Bhai's voice: `n-<key>.mp3` (the owner records them with ElevenLabs; n-champion, n-dark, n-ma, n-murgi, n-oneMore are still the free Microsoft Edge voice bn-BD-PradeepNeural / NabanitaNeural for Ma). **After adding or replacing a voice file run `npm run voices`**: it measures every n-*.mp3 into `shared/voices.js`, which the server waits and the client queue use; a test fails if it is out of date or a file is named `.mp3.mp3`. Keys are listed in `VOICES` in sound.js; subtitles are `SAY` in text.js and should match what the recording says. Lines with a player's name use a generic recording; the name is only in the subtitle, so people and bots sound the same. Ma (`kind: 'far'`) is played quiet, muffled and with an echo, as if called from the house. The result scene's timeline is `sceneMarks` in shared/scene.js.
Sounds outside the result scene are cued in `director.js`.

## Deploy

Render **Web Service** (not Static Site; Vercel/Netlify cannot run the Socket.io server). Build `npm install --include=dev && npm run build`, start `npm start`. Run exactly one instance: queue and rooms live in memory. Free plan sleeps after 15 minutes idle and loses rooms on restart.

## Working style (owner's preferences)

- Stay in scope: do only what was asked; do not bring back features that are not in the current code.
- Explain the root cause before changing code for a bug.
- Test programmatically before declaring something works (npm test, and a browser check for UI/3D changes; Playwright + SwiftShader works headless but is slow).
- Deliver complete working output; do not restart or duplicate earlier work.
- Bug reports from the owner are short and contain verbatim errors; reproduce first.
- Never label bots as bots in the UI.
