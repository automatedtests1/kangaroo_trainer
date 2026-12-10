# Kangaroo Math Trainer

A single-file practice game for the Math Kangaroo (Kenguru) contest, grades 3–5.

- `index.html` – English version
- `index.uk.html` – Ukrainian version («Тренажер “Кенгуру”»)

## Features
- 73 original Kangaroo-style tasks (3, 4 and 5 points) in seven topics
- XP, levels, streaks, badges and a champions tab
- 12- and 24-question mock tests with a timer and Kangaroo-style scoring (wrong answer = −¼ of the points)
- Mistakes page, strategy tips and trick cards

## Run
Open either HTML file in a browser. There is no build step and no dependencies. Progress is saved in the browser's localStorage.

## Shared champions table (Firebase)
The Champions tab can show a global leaderboard stored in Cloud Firestore (project `kangaroo-trainer`, collection `champions`). Players opt in with a checkbox and are shown by nickname, level and XP only. The page talks to Firestore through its REST API, so no build step is needed. Security rules are in `firestore.rules` (public read, validated writes, XP can only increase, no deletes). Scores are not authenticated, so the table is for fun, not for prizes.

The leaderboard only works on the hosted site, not inside an embedded preview. Deploy with:

```
firebase deploy --only hosting,firestore:rules --project kangaroo-trainer
```

## Notes
The tasks are new puzzles written in the style of past papers, not copies. The official tasks belong to the Kangourou sans Frontières association; past papers are in the archive at https://kangaroo.com.ua.
