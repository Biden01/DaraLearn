-- Каталогтағы суреттің қамтылуы - ТЕК ОҚИДЫ
--
--   sudo docker exec -i ustazon_db psql -U postgres -d ustazon \
--     < /opt/ustazon/UstazOn-backend/maintenance/20_image_coverage.sql

\echo '=== 1. Жалпы ==='
SELECT
    COUNT(*) AS korinetin,
    COUNT(*) FILTER (WHERE img1_url IS NOT NULL AND btrim(img1_url) <> '' AND img1_url <> 'None') AS sureti_bar,
    COUNT(*) FILTER (WHERE img1_url IS NULL OR btrim(img1_url) = '' OR img1_url = 'None')          AS suretsiz
FROM cards c
WHERE NOT EXISTS (SELECT 1 FROM card_issues i WHERE i.card_id = c.id);

\echo '=== 2. Суретсіздер неге негізделген ==='
SELECT
    CASE
        WHEN file_path IS NOT NULL AND btrim(file_path) <> '' AND file_path <> 'None' THEN 'файл'
        WHEN url IS NOT NULL AND btrim(url) <> '' AND url <> 'None' THEN 'сілтеме'
        ELSE 'белгісіз'
    END AS negizi,
    COUNT(*) AS sany
FROM cards c
WHERE NOT EXISTS (SELECT 1 FROM card_issues i WHERE i.card_id = c.id)
  AND (img1_url IS NULL OR btrim(img1_url) = '' OR img1_url = 'None')
GROUP BY 1 ORDER BY sany DESC;

\echo '=== 3. Файлға негізделген суретсіздердің кеңейтімі ==='
SELECT lower(regexp_replace(file_path, '^.*\.', '')) AS keneitim, COUNT(*) AS sany
FROM cards c
WHERE NOT EXISTS (SELECT 1 FROM card_issues i WHERE i.card_id = c.id)
  AND (img1_url IS NULL OR btrim(img1_url) = '' OR img1_url = 'None')
  AND file_path IS NOT NULL AND btrim(file_path) <> '' AND file_path <> 'None'
GROUP BY 1 ORDER BY sany DESC LIMIT 12;

\echo '=== 4. Пән бойынша қамту ==='
SELECT s.name AS pan,
       COUNT(*) AS korinetin,
       COUNT(*) FILTER (WHERE c.img1_url IS NOT NULL AND btrim(c.img1_url) <> '' AND c.img1_url <> 'None') AS sureti_bar
FROM cards c
JOIN card_subject cs ON cs.card_id = c.id
JOIN subjects s ON s.id = cs.subject_id
WHERE NOT EXISTS (SELECT 1 FROM card_issues i WHERE i.card_id = c.id)
GROUP BY s.name ORDER BY korinetin DESC;
