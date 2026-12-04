-- «Қоқыс» тақырыптарды тазалау.
--
-- Ескі базадан "None" (жол ретінде), "-", "null" деген атаумен тақырыптар
-- көшкен. Соның ең көбіне - атауы "None" тақырыпқа 6158 карточка, "-" деген
-- тақырыпқа 40 карточка тіркелген. Сүзгіде бұл "None" деген чип болып
-- шығады, яғни пайдаланушыға мағынасыз.
--
-- Шешім: сол карточкалардың topic_id-ін NULL қылып, бос қалған қоқыс
-- тақырыптарды жоямыз. Фронтенд мұндай атауларды сүзгіден әлдеқашан
-- шығарып тастайды, бірақ деректің өзі де таза болуы керек.

BEGIN;

-- Алдын ала көрсету
SELECT t.id, t.topic, count(c.id) AS cards
  FROM card_topics t
  LEFT JOIN cards c ON c.topic_id = t.id
 WHERE btrim(lower(coalesce(t.topic, ''))) IN ('none', 'null', '-', '')
 GROUP BY t.id, t.topic
 ORDER BY cards DESC;

UPDATE cards SET topic_id = NULL, updated_at = now()
 WHERE topic_id IN (
     SELECT id FROM card_topics
      WHERE btrim(lower(coalesce(topic, ''))) IN ('none', 'null', '-', '')
 );

-- Қоқыс тақырыптардың өзін жоямыз (балалары болса - тимейміз)
DELETE FROM card_topics
 WHERE btrim(lower(coalesce(topic, ''))) IN ('none', 'null', '-', '')
   AND NOT EXISTS (
       SELECT 1 FROM card_topics child WHERE child.parent_topic_id = card_topics.id
   );

SELECT count(*) AS topics_left FROM card_topics;

COMMIT;
