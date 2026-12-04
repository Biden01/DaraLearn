-- Дубликаттарды ТАЛДАУ (тек SELECT, ештеңе өзгертпейді).
--
-- 03-есебі 2350 топ / 3958 жазба көрсетті, бірақ тексергенде сол топтардағы
-- карточкалардың url де, file_path та бос болып шықты: кілт («атау + бөлім +
-- url + file») мұндай жағдайда тек атауға тіреледі де, тақырыбы/пәні бөлек
-- материалдарды бір топқа қосып жібереді. Нақты сандарды көрейік.

\echo '--- 1) Мазмұны жоқ карточкалар (url де, file_path та бос)'
SELECT count(*) FILTER (WHERE coalesce(url, '') = '' AND coalesce(file_path, '') = '') AS no_content,
       count(*) AS total
  FROM cards;

\echo '--- 2) 03-тегі топтар: мазмұны бар/жоқ бөлінісінде'
WITH g AS (
    SELECT coalesce(url, '') AS u, coalesce(file_path, '') AS f, count(*) AS c
      FROM cards
     GROUP BY name, window_id, coalesce(url, ''), coalesce(file_path, '')
    HAVING count(*) > 1
)
SELECT CASE WHEN u = '' AND f = '' THEN 'мазмұны жоқ' ELSE 'мазмұны бар' END AS kind,
       count(*) AS groups,
       sum(c - 1) AS extra_rows
  FROM g
 GROUP BY 1
 ORDER BY 1;

\echo '--- 3) Қатаң кілт: атау+бөлім+url+файл+тақырып+пәндер жиыны (тек мазмұны барлар)'
WITH s AS (
    SELECT c.id, c.name, c.window_id,
           coalesce(c.url, '') AS u, coalesce(c.file_path, '') AS f, c.topic_id,
           coalesce((SELECT array_agg(cs.subject_id ORDER BY cs.subject_id)
                       FROM card_subject cs WHERE cs.card_id = c.id), '{}') AS subj
      FROM cards c
     WHERE coalesce(c.url, '') <> '' OR coalesce(c.file_path, '') <> ''
), g AS (
    SELECT count(*) AS c FROM s
     GROUP BY name, window_id, u, f, topic_id, subj
    HAVING count(*) > 1
)
SELECT count(*) AS strict_groups, coalesce(sum(c - 1), 0) AS strict_rows_to_delete FROM g;

\echo '--- 4) Қатаң кілт бойынша ең үлкен 10 топ'
WITH s AS (
    SELECT c.id, c.name, c.window_id,
           coalesce(c.url, '') AS u, coalesce(c.file_path, '') AS f, c.topic_id,
           coalesce((SELECT array_agg(cs.subject_id ORDER BY cs.subject_id)
                       FROM card_subject cs WHERE cs.card_id = c.id), '{}') AS subj
      FROM cards c
     WHERE coalesce(c.url, '') <> '' OR coalesce(c.file_path, '') <> ''
)
SELECT count(*) AS copies, min(id) AS keep_id, left(name, 50) AS name, window_id, topic_id
  FROM s
 GROUP BY name, window_id, u, f, topic_id, subj
HAVING count(*) > 1
 ORDER BY count(*) DESC
 LIMIT 10;
