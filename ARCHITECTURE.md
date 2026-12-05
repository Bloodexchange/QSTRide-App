# Architecture
`app/` contains Expo Router routes and screens. `src/domain/` owns measurement rules and privacy. `src/data/` owns SQLite and incremental GPS writes. `src/components/` owns maps and shared controls. The Node API in `server/` owns Better Auth sessions, private workout backups and distance rankings in persistent SQLite. Saved local workouts use an account-scoped queue so recording still works offline. GPS coordinates are sent only when the athlete exports or enables private route backup. The public leaderboard aggregates opted-in workout distance and reads only public nicknames.

The background task ingests each GPS batch in a transaction. On a cold UI launch, recovery pauses an unfinished recording at its last reliable location time, then removes any surviving registration. Resuming starts a new segment so the interruption adds no distance.

## Design system
Graphite #0A0A0B canvas, #1C1C1F surfaces, white type and chartreuse #C5FF38 action surfaces with black labels. Light mode uses dark green for accent text. Use platform typography, prominent tabular measurements, 8/16/24 spacing, rounded surfaces, 48-point controls and a single emphasized Record tab. QS route monogram is provisional.
