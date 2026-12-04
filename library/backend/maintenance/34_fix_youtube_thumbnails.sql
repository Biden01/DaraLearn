-- YouTube нобайларын 16:9 нұсқасына ауыстыру - 11 карточка
--
-- «ЖИ 0-ден бастап» сабақтарының суреті қисық көрінетін. Себебі:
-- `hqdefault.jpg` - 480×360, яғни 4:3, ал видеоның өзі 16:9. YouTube
-- айырманы үсті-астынан ҚАРА ЖОЛАҚПЕН толтырады да, карточкаға
-- қиылғанда сол жолақтар көрініп, сурет қисайғандай әсер береді.
--
-- `maxresdefault.jpg` - 1280×720, нақ 16:9, жолақсыз. Он видеоның
-- бәрінде бар екені тексерілді.
--
-- Сонымен қатар 47444 карточкасының суреті мүлде бөтен еді: бір
-- университеттің жарнамалық баннері, әрі ол бүгін 301 қайтарады (яғни
-- жұмыс істемейді). Оның орнына өз видеосының нобайы қойылады.
--
--   sudo docker exec -i ustazon_db psql -U postgres -d ustazon \
--     < /opt/ustazon/UstazOn-backend/maintenance/34_fix_youtube_thumbnails.sql

BEGIN;

CREATE TEMP TABLE yt_34 (card_id integer PRIMARY KEY, img text);
INSERT INTO yt_34 (card_id, img) VALUES
    (47473, 'https://img.youtube.com/vi/YNM-1ubeJCI/maxresdefault.jpg'),
    (47474, 'https://img.youtube.com/vi/nCnjlihajPQ/maxresdefault.jpg'),
    (47475, 'https://img.youtube.com/vi/dTKwNBPqSTM/maxresdefault.jpg'),
    (47476, 'https://img.youtube.com/vi/AiqANQBsqT8/maxresdefault.jpg'),
    (47477, 'https://img.youtube.com/vi/zgg_cJ_f6PY/maxresdefault.jpg'),
    (47478, 'https://img.youtube.com/vi/rnqpbj99U2E/maxresdefault.jpg'),
    (47479, 'https://img.youtube.com/vi/Pw1sE0mJIjM/maxresdefault.jpg'),
    (47480, 'https://img.youtube.com/vi/SuqhVFEpuaM/maxresdefault.jpg'),
    (47481, 'https://img.youtube.com/vi/vW0I2aDFTwg/maxresdefault.jpg'),
    (47482, 'https://img.youtube.com/vi/yyR55DcVnbI/maxresdefault.jpg'),
    (47444, 'https://img.youtube.com/vi/o8ZB-yASuEY/maxresdefault.jpg');

\echo '=== Ауыстыру алдында ==='
SELECT id, LEFT(img1_url, 58) AS eski FROM cards WHERE id IN (SELECT card_id FROM yt_34) ORDER BY id LIMIT 4;

INSERT INTO card_thumb_backup_17 (card_id, old_img_url)
SELECT c.id, c.img1_url FROM cards c JOIN yt_34 y ON y.card_id = c.id
ON CONFLICT DO NOTHING;

UPDATE cards c SET img1_url = y.img FROM yt_34 y WHERE c.id = y.card_id;

\echo '=== Кейін ==='
SELECT id, LEFT(img1_url, 58) AS zhana FROM cards WHERE id IN (SELECT card_id FROM yt_34) ORDER BY id LIMIT 4;

COMMIT;
