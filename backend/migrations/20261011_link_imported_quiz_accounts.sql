-- Link only orphaned Quizard results to an unambiguous existing account.
-- Scores, original Bangladesh dates, and existing account links are preserved.
WITH identities AS (
 SELECT regexp_replace(regexp_replace(username, '^880', ''), '^0', '') AS phone,
        min(id) AS user_id
 FROM auth_user
 WHERE username ~ '^(880|0)?1[0-9]{9}$'
 GROUP BY regexp_replace(regexp_replace(username, '^880', ''), '^0', '')
 HAVING count(*) = 1
), linked AS (
 UPDATE quizapp_quizplaysummery q SET user_id = i.user_id
 FROM identities i
 WHERE q.user_id IS NULL AND q.portal_id = 15
   AND regexp_replace(regexp_replace(q.msisdn, '^880', ''), '^0', '') = i.phone
 RETURNING q.id
)
SELECT count(*)::int AS linked_results FROM linked;
