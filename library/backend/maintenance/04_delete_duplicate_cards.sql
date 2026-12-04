-- ДУБЛИКАТТАРДЫ ӨШІРУ (қатаң кілтпен).
--
-- НАЗАР АУДАРЫҢЫЗ: алдымен 08_duplicate_analysis.sql-ді орындаңыз.
--
-- Бұрынғы нұсқа «атау + бөлім + url + файл» бойынша топтайтын. Бірақ
-- каталогта url де, file_path та бос карточкалар бар - олар үшін кілт тек
-- атауға тіреліп, тақырыбы мен пәні бөлек материалдар бір топқа түсіп
-- кететін. Сондықтан кілтке тақырып пен пәндер жиыны қосылды, әрі
-- мазмұнсыз карточкалар мүлде қарастырылмайды.
--
-- Әр топтан ең кіші id (ең ескі жазба) қалады. Таңдаулыға қосылған
-- карточкалар өшпейді. Файл ROLLBACK-пен аяқталады: санын көріп,
-- COMMIT-ке ауыстырып қайта жүгіртесіз.

BEGIN;

CREATE TEMP TABLE dupes_to_delete AS
WITH s AS (
    SELECT c.id, c.name, c.window_id,
           coalesce(c.url, '') AS u, coalesce(c.file_path, '') AS f, c.topic_id,
           coalesce((SELECT array_agg(cs.subject_id ORDER BY cs.subject_id)
                       FROM card_subject cs WHERE cs.card_id = c.id), '{}') AS subj
      FROM cards c
     -- Мазмұны жоқ карточкаларға тимейміз
     WHERE coalesce(c.url, '') <> '' OR coalesce(c.file_path, '') <> ''
), keepers AS (
    SELECT name, window_id, u, f, topic_id, subj, min(id) AS keep_id
      FROM s
     GROUP BY name, window_id, u, f, topic_id, subj
    HAVING count(*) > 1
)
SELECT s.id
  FROM s
  JOIN keepers k
    ON s.name = k.name
   AND s.window_id IS NOT DISTINCT FROM k.window_id
   AND s.u = k.u AND s.f = k.f
   AND s.topic_id IS NOT DISTINCT FROM k.topic_id
   AND s.subj = k.subj
 WHERE s.id <> k.keep_id;

SELECT count(*) AS will_delete FROM dupes_to_delete;

-- Таңдаулыға қосылғандарды қалдырамыз
DELETE FROM dupes_to_delete d
 WHERE EXISTS (SELECT 1 FROM card_favorites f WHERE f.card_id = d.id);

SELECT count(*) AS will_delete_after_favorites_check FROM dupes_to_delete;

DELETE FROM cards WHERE id IN (SELECT id FROM dupes_to_delete);

-- Сандар дұрыс болса ROLLBACK-ті COMMIT-ке ауыстырыңыз:
ROLLBACK;
