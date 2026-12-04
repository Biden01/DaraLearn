-- Сыныпты бірдей атаулы карточкалардан қалпына келтіру
--
-- Каталогта 7 083 карточка 1-сынып деп тұр, ал 2-4 сыныптарда небәрі
-- 45, 78, 35. Бұл ескі жүйеден келген: өріс толтырылмаса 1 болып
-- қалған. 26-скрипт атауында сынып жазылғандарын түзеткен, бірақ
-- көпшілігінде атауда сан жоқ.
--
-- Мысалы «Айнымалысы модуль таңбасының ішінде берілген бір айнымалысы
-- бар теңдеулер» деген алты карточканың бірі 6-сынып, бесеуі 1-сынып.
-- Атауы да, пәні де бірдей - демек сыныбы да сол.
--
-- Ереже қатаң: атауы ДӘЛ бірдей, пәні ортақ, және туыстарының бәрі
-- БІР ҒАНА сыныпты көрсетуі керек. Әртүрлі сынып шықса - тиіспейміз.
--
-- Ескі мәндер card_grade_backup_25 кестесіне жазылады.
--
--   sudo docker exec -i ustazon_db psql -U postgres -d ustazon \
--     < /opt/ustazon/UstazOn-backend/maintenance/29_grade_from_siblings.sql

BEGIN;

CREATE TEMP TABLE usynys_29 AS
WITH korinetin AS (
    SELECT c.id, c.grade, btrim(lower(c.name)) AS nm, cs.subject_id
    FROM cards c
    JOIN card_subject cs ON cs.card_id = c.id
    WHERE NOT EXISTS (SELECT 1 FROM card_issues i WHERE i.card_id = c.id)
      AND btrim(c.name) <> ''
),
tuys AS (
    SELECT nm, subject_id,
           COUNT(DISTINCT grade) FILTER (WHERE grade IS NOT NULL AND grade <> 1) AS turleri,
           MIN(grade)            FILTER (WHERE grade IS NOT NULL AND grade <> 1) AS synyp
    FROM korinetin
    GROUP BY nm, subject_id
)
SELECT DISTINCT k.id AS card_id, t.synyp AS grade
FROM korinetin k
JOIN tuys t ON t.nm = k.nm AND t.subject_id = k.subject_id
WHERE k.grade = 1 AND t.turleri = 1;

\echo '=== Түзетілетін карточка ==='
SELECT COUNT(*) AS sany FROM usynys_29;

INSERT INTO card_grade_backup_25 (card_id, old_grade, old_quarter)
SELECT c.id, c.grade, c.quarter FROM cards c JOIN usynys_29 u ON u.card_id = c.id
ON CONFLICT (card_id) DO NOTHING;

UPDATE cards c SET grade = u.grade
FROM usynys_29 u WHERE c.id = u.card_id AND c.grade = 1;

\echo '=== Сынып бойынша таралуы ==='
SELECT grade, COUNT(*) AS sany FROM cards c
WHERE NOT EXISTS (SELECT 1 FROM card_issues i WHERE i.card_id = c.id) AND grade IS NOT NULL
GROUP BY grade ORDER BY grade;

COMMIT;
