-- Бір карточканың бұзылған нобай сілтемесін тазалау
--
-- 22-скрипт алғашында 13 нобай қойған. Солардың біреуі (card 47632)
-- PowerPoint ішінен шыққанмен, бос ақ слайд болып шықты - оны дискіден
-- өшірдім, бірақ дерекқорда сілтеме қалып қойды да, карточка бұзылған
-- суретті көрсетіп тұр (HTTP 404).
--
-- Сілтемені алып тастаймыз: сонда карточка интерфейстегі өз түр
-- мұқабасын көрсетеді - бұл бос ақ суреттен де, бұзылған суреттен де
-- артық.
--
--   sudo docker exec -i ustazon_db psql -U postgres -d ustazon \
--     < /opt/ustazon/UstazOn-backend/maintenance/23_fix_blank_thumbnail.sql

BEGIN;

\echo '=== Тазалау алдында ==='
SELECT id, img1_url FROM cards WHERE id = 47632;

UPDATE cards SET img1_url = NULL
WHERE id = 47632 AND img1_url = '/media/cards/thumbs/47632.jpeg';

DELETE FROM card_thumb_backup_17 WHERE card_id = 47632;

\echo '=== Тазалаудан кейін ==='
SELECT id, img1_url FROM cards WHERE id = 47632;

\echo '=== Бұзылған нобай қалды ма (0 болуы тиіс) ==='
SELECT COUNT(*) AS buzylgan FROM cards
WHERE img1_url LIKE '/media/cards/thumbs/%'
  AND id NOT IN (44587,44589,44591,44592,44640,44641,44643,46976,46977,47399,47435,47457);

COMMIT;
