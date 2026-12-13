# Quiz completion and natural timeout

A round commits when all presented questions have accepted answers, or when the server-owned CMS timer expires normally. Timeouts retain the accepted server score and full question count; unanswered questions earn no points. An interrupted attempt never writes a local result or consumes a completed round.

QuestionBody waits for the start response, verifies the question total, and starts its countdown from the returned remaining duration. It waits for the current answer request before completion and disables answer controls during commit. Failed answer requests cancel the attempt; completion transport failures have an explicit retry button. Business rejections are no longer retried as encrypted/JSON alternate payloads or shown in a blocking browser alert.

The backend checks its Redis start instant and duration, not a browser-supplied elapsed time. An early partial submission still returns ROUND_INCOMPLETE. The database transaction and committed-result recovery preserve one result and one reward issuance on retries.

The React dependency-array warning seen during development occurs when Fast Refresh retains an effect from the previous file version with a different dependency count. A full page reload initializes the updated effect; this does not explain a backend 409.

Question prompts use the same `font-bengali` family and bold weight as the answer options, keeping the larger question size for readability.
