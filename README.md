# চোর পুলিশ 3D

৫–১০ জনের party game: online matchmaking ar private room. React Three Fiber, Socket.io, Express.

## Duita mode

- **শুরু করুন (online match):** queue-te 5 jon hole shathe shathe match shuru. 15 second-e 5 jon na
  hole faka jaygay computer player bose. 5 round, kono host nai, server nijei chalay.
- **প্রাইভেট রুম:** age-r moto: code/link diye 5–10 jon, host shuru kore, joto khushi round.
  Ekhane computer player nai.

## Chalano (Node 22.12 ba tar por)

    npm install
    npm run dev          # browser-e http://localhost:5173

Eki Wi-Fi-r phone theke khelte: terminal-e Vite je "Network" link dekhay sheta kholun.

## Eka test korbo kivabe

Online match: ekta tab-ei শুরু করুন chapun, 15 second por match shuru hobe.

Private room: 5ta browser tab kholun. Prothom tab-e room banan, baki 4ta-te invite link diye dhukun.

    npm test             # rules + socket + matchmaking test

## Deploy

Ek-ta Node service-i jothesto (server nijei build kora client dey).

    Build command:  npm install --include=dev && npm run build
    Start command:  npm start        # PORT env variable pore

Socket connection khola rakhte hoy, tai always-on Node host lagbe (serverless na).
Tai Vercel ba Netlify-te cholbe na. Render-e "Web Service" hisebe din ("Static Site" na).
Deploy na kora porjonto onno jaygar manush apnar sathe match pabe na. Ekta-i server chalaben:
queue ar room memory-te thake, tai ekadhik instance dile player-ra alada hoye jabe.

## Maar-er scene

Age police dour diye je-ke chor bhabche tar kache giye hat-kora pore ("তুইই চোর!"). Tarpor: police chor dhorle: sobai khushi, chor "আরে বাপরে", tarpor sobai mile dhulai. Vul dhorle: chor
"আমি অন্য লেভেলের চোর" bole dour, police "আরে বাপরে", tarpor police-ke dhulai. Shob timing
client/src/show.js e (MARKS, sounds, speech). Sound file client/public/sounds/ e; notun clip dile
client/src/sound.js er CLIPS list-e naam jog korun. Scene "এড়িয়ে যান" diye skip kora jay.

## Kothay ki bodlaben

| Ki | File |
| --- | --- |
| Point, player limit, police-er shomoy | shared/rules.js |
| Pick, reveal, reconnect, match-fill timer | server/room.js (TIMINGS) |
| Online match-er player, round, police shomoy | shared/rules.js (PUBLIC_*) |
| Computer player-der naam | server/bots.js |
| Matchmaking queue | server/matchmaker.js |
| Role-er naam, error lekha | client/src/text.js |
| Baki UI lekha | client/src/ui/ |
| Uthan, character, chit, camera | client/src/scene/ |
| 3D model | client/public/models/ |
| HUD ar button-er design | client/src/styles.css |

## Jana dorkar

- Room server-er memory-te thake. Server restart hole shob room muche jay.
- Gopon role shudhu nij player-er kache jay (`Room.view`).
- Net chole gele 60 second jayga thake. Er moddhe round-er timer gulo cholte thake, tai round
  nijei shesh hote pare. 60 second por-o round cholle sheta batil hoy.
- Online match-e 20 second jayga thake. Er por, ba keu ber hoye gele, tar jaygay computer player
  khele; match batil hoy na.
- Computer player-ke screen-e alada kore dekhano hoy na, tara onno player-er gopon role-o jane na.
- Manush, gach, jhop CC0 model (credit: client/public/models/CREDITS.txt). Ghor, khorer gada, bera,
  kola gach code diye banano. Audio file nei, sound code-e toiri.
- Onno model boshate chaile .glb file client/public/models/ e rakhun. Manusher model-e Idle, Sitting,
  Run, Clapping animation ar haar-er naam Character.jsx er sathe milte hobe.
- Full screen: Android o computer-e button ache. iPhone-e Safari theke "Add to Home Screen" korun.
- Ekhono nei: account/level/coin, leaderboard, friends, chat, kharap naam filter, report, onno map.
