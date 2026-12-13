# CMS question difficulty selection

The Rules Studio now offers **Question difficulty** for every quiz event. This choice is stored in the existing rule `theme` JSON as `questionSelectionMode` and sent through the existing create/update rule APIs.

| CMS choice | Stored mode | Backend behavior |
| --- | --- | --- |
| Adapt to each player’s event rating | `adaptive` | Stronger event ratings receive harder mixes. Newer eligible questions are favored. |
| Same difficulty mix for everyone | `balanced` | Equal quotas across six levels, with newer eligible questions favored. |
| Same mix without freshness priority | `random` | Equal level quotas, without the recency boost. |

All modes retain category balance, repeat avoidance, and approved/scheduled question eligibility. The backend supplies the questions; the browser does not send a trusted rating or choose a difficulty. Existing gameplay response shapes and scoring remain compatible.

Gameplay now keeps questions and timers behind the server-session readiness check. Failed session startup shows the loading component's error state instead of playable questions. Trials remain local practice and do not create a paid Redis session. The tracked question-flow regression test covers failed startup and failed answer requests; its browser storage fixture includes `removeItem` to model result-cache cleanup correctly.

Rules without an explicit mode display **adaptive**, matching the backend's default. Creating a tournament sets its mode through the same form. Use **balanced** for tournaments awarding prizes based on raw correct-answer scores, because an adaptive mix makes those scores less comparable.

Question authoring continues to use the existing six complexity levels. The backend now validates integer difficulty levels 1–6 consistently across create, edit, and bulk imports. Arrays of historical levels are interpreted as their rounded average. This does not change points per answer.

The backend documentation `docs/09-cms-tournament-rules-and-questions.md` describes the exact rating mixes, cold-start behavior, freshness weighting, fallback rules, and integration tests.
