-- «None» деген ЖОЛДЫ нағыз NULL-ға айналдыру.
--
-- Миграция кезінде Python-ның None мәні мәтін болып жазылған: cards.url,
-- file_path, img*_url, video1_* өрістерінде 'None' деген жол тұр. Салдары:
--   * карточка «мазмұны бар» болып көрінеді, ашқанда бос/сынық шығады;
--   * дубликат талдауы бұрыс нәтиже береді (бәрінің кілті бірдей 'None');
--   * фронтенд src="None" деп iframe/сілтеме жасауы мүмкін.
--
-- Тек мағынасыз мәндер тазаланады: 'None', 'none', 'null', 'NULL', '-', ''.

\echo '--- ДЕЙІН: қай өрісте қанша «None» жол бар'
SELECT 'url' AS field, count(*) FROM cards WHERE btrim(coalesce(url, '')) IN ('None','none','null','NULL','-','')
UNION ALL SELECT 'file_path', count(*) FROM cards WHERE btrim(coalesce(file_path, '')) IN ('None','none','null','NULL','-','')
UNION ALL SELECT 'img1_url', count(*) FROM cards WHERE btrim(coalesce(img1_url, '')) IN ('None','none','null','NULL','-','')
UNION ALL SELECT 'video1_url', count(*) FROM cards WHERE btrim(coalesce(video1_url, '')) IN ('None','none','null','NULL','-','')
UNION ALL SELECT 'video1_file_path', count(*) FROM cards WHERE btrim(coalesce(video1_file_path, '')) IN ('None','none','null','NULL','-','');

BEGIN;

UPDATE cards SET url = NULL, updated_at = now()
 WHERE btrim(coalesce(url, '')) IN ('None','none','null','NULL','-','') AND url IS NOT NULL;

UPDATE cards SET file_path = NULL, updated_at = now()
 WHERE btrim(coalesce(file_path, '')) IN ('None','none','null','NULL','-','') AND file_path IS NOT NULL;

UPDATE cards SET img1_url = NULL WHERE btrim(coalesce(img1_url, '')) IN ('None','none','null','NULL','-','') AND img1_url IS NOT NULL;
UPDATE cards SET img2_url = NULL WHERE btrim(coalesce(img2_url, '')) IN ('None','none','null','NULL','-','') AND img2_url IS NOT NULL;
UPDATE cards SET img3_url = NULL WHERE btrim(coalesce(img3_url, '')) IN ('None','none','null','NULL','-','') AND img3_url IS NOT NULL;
UPDATE cards SET img4_url = NULL WHERE btrim(coalesce(img4_url, '')) IN ('None','none','null','NULL','-','') AND img4_url IS NOT NULL;
UPDATE cards SET img5_url = NULL WHERE btrim(coalesce(img5_url, '')) IN ('None','none','null','NULL','-','') AND img5_url IS NOT NULL;

UPDATE cards SET video1_url = NULL WHERE btrim(coalesce(video1_url, '')) IN ('None','none','null','NULL','-','') AND video1_url IS NOT NULL;
UPDATE cards SET video1_file_path = NULL WHERE btrim(coalesce(video1_file_path, '')) IN ('None','none','null','NULL','-','') AND video1_file_path IS NOT NULL;

COMMIT;

\echo '--- КЕЙІН: мазмұны мүлде жоқ карточкалар (url, file_path, video - бәрі бос)'
SELECT count(*) AS no_content_cards
  FROM cards
 WHERE coalesce(url, '') = '' AND coalesce(file_path, '') = ''
   AND coalesce(video1_url, '') = '' AND coalesce(video1_file_path, '') = '';

\echo '--- КЕЙІН: мазмұнсыз карточкалар бөлім бойынша'
SELECT c.window_id, w.name, count(*) AS cards
  FROM cards c LEFT JOIN windows w ON w.id = c.window_id
 WHERE coalesce(c.url, '') = '' AND coalesce(c.file_path, '') = ''
   AND coalesce(c.video1_url, '') = '' AND coalesce(c.video1_file_path, '') = ''
 GROUP BY c.window_id, w.name
 ORDER BY count(*) DESC
 LIMIT 10;
