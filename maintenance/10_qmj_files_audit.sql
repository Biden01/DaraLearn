-- ҚМЖ файлдарының аудиті
--
-- Себебі: сайтта «Файлдар жоқ» деп тұр. API таңдамасы (6 түрлі бетте 600
-- жазба), диск іздеуі (media/files/ бос, қалта да жоқ) және ескі Django
-- дерекқоры (db.sqlite3 0 байт) - үшеуі де файл жоқ дегенді көрсетті.
-- Бұл сұрау соны бүкіл кесте бойынша түпкілікті растайды.
--
-- Қолданылуы (тек ОҚИДЫ, ештеңе өзгертпейді):
--   docker exec -i <postgres_container> psql -U postgres -d ustazon \
--     < maintenance/10_qmj_files_audit.sql

\echo '=== 1. ҚМЖ жазбаларының жалпы саны ==='
SELECT COUNT(*) AS barlygy FROM qmj;

\echo '=== 2. Негізгі file өрісі толтырылғандар ==='
SELECT
    COUNT(*) FILTER (WHERE file IS NULL OR file = '' OR file = 'None') AS filesiz,
    COUNT(*) FILTER (WHERE file IS NOT NULL AND file <> '' AND file <> 'None') AS fily_bar
FROM qmj;

\echo '=== 3. qmj_files кестесіндегі тіркеме файлдар ==='
SELECT COUNT(*) AS tirkeme_fail FROM qmj_files;

\echo '=== 4. Файлы бар ҚМЖ-лар (болса, алғашқы 20) ==='
SELECT q.id, q.grade, q.quarter, q.code, LEFT(q.title, 40) AS tagyryp, q.file
FROM qmj q
WHERE q.file IS NOT NULL AND q.file <> '' AND q.file <> 'None'
ORDER BY q.id
LIMIT 20;

\echo '=== 5. Мазмұн сапасы: оқу мақсаттары бар ма ==='
SELECT
    COUNT(*) FILTER (WHERE text IS NULL OR btrim(text) = '')                 AS bos_text,
    COUNT(*) FILTER (WHERE btrim(text) = btrim(title))                       AS text_tagyrypty_kaytalaidy,
    COUNT(*) FILTER (WHERE text IS NOT NULL AND btrim(text) <> ''
                       AND btrim(text) <> btrim(title))                      AS nagyz_maksattar
FROM qmj;
