-- Түзетілген тексеруден кейін қайта сканерлеу нені жасыратыны - АЛДЫН АЛА
--
-- Табылған ақау: тексеру `url` мен `video1_url` өрістерінде не тұрса да,
-- оны сыртқы сілтеме деп есептейтін. Шын мәнінде олардың бір бөлігінде
-- сілтеме емес, жергілікті файл жолы (`files/prezatemp/IMG_0628.MP4`)
-- немесе жай мәтін жазылған. Нәтижесінде файлы да, видеосы да дискіде
-- жоқ карточкалар «жарамды» саналып, каталогта тұрған - мұғалім ашқанда
-- бос бет көретін.
--
-- Түзетілген тексеру мәннің ішінде http бар-жоғын қарайды, ал жол болса
-- дискіден іздейді.
--
-- Бұл сұрау ЕШТЕҢЕ ӨЗГЕРТПЕЙДІ. Нақты жасыру үшін CRM-дегі
-- «Қайта сканерлеу» батырмасын басу керек.
--
--   sudo docker exec -i ustazon_db psql -U postgres -d ustazon \
--     < /opt/ustazon/UstazOn-backend/maintenance/21_preview_rescan_effect.sql

\echo '=== 1. Қазір каталогта ==='
SELECT COUNT(*) AS korinetin FROM cards c
WHERE NOT EXISTS (SELECT 1 FROM card_issues i WHERE i.card_id = c.id);

\echo '=== 2. url өрісінде сілтеме ЕМЕС нәрсе тұрғандар ==='
SELECT COUNT(*) AS sany
FROM cards c
WHERE NOT EXISTS (SELECT 1 FROM card_issues i WHERE i.card_id = c.id)
  AND c.url IS NOT NULL AND btrim(c.url) <> '' AND c.url <> 'None'
  AND c.url NOT ILIKE '%http%';

\echo '=== 3. video1_url өрісінде сілтеме ЕМЕС нәрсе тұрғандар ==='
SELECT COUNT(*) AS sany
FROM cards c
WHERE NOT EXISTS (SELECT 1 FROM card_issues i WHERE i.card_id = c.id)
  AND c.video1_url IS NOT NULL AND btrim(c.video1_url) <> '' AND c.video1_url <> 'None'
  AND c.video1_url NOT ILIKE '%http%';

\echo '=== 4. Ең қауіптісі: сілтемесі де, видеосы да жол/мәтін ==='
SELECT COUNT(*) AS sany
FROM cards c
WHERE NOT EXISTS (SELECT 1 FROM card_issues i WHERE i.card_id = c.id)
  AND (c.url IS NULL OR btrim(c.url) = '' OR c.url = 'None' OR c.url NOT ILIKE '%http%')
  AND (c.video1_url IS NULL OR btrim(c.video1_url) = '' OR c.video1_url = 'None'
       OR c.video1_url NOT ILIKE '%http%');

\echo '=== 5. Солардың файл жолдары қайда көрсетеді (топ 10) ==='
SELECT split_part(c.file_path, '/', 1) || '/' || split_part(c.file_path, '/', 2) AS qalta,
       COUNT(*) AS sany
FROM cards c
WHERE NOT EXISTS (SELECT 1 FROM card_issues i WHERE i.card_id = c.id)
  AND (c.url IS NULL OR btrim(c.url) = '' OR c.url = 'None' OR c.url NOT ILIKE '%http%')
  AND (c.video1_url IS NULL OR btrim(c.video1_url) = '' OR c.video1_url = 'None'
       OR c.video1_url NOT ILIKE '%http%')
  AND c.file_path IS NOT NULL AND btrim(c.file_path) <> '' AND c.file_path <> 'None'
GROUP BY 1 ORDER BY sany DESC LIMIT 10;
