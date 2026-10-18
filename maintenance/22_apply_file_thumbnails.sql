-- Office файлының ішінен шыққан нобайлар - 13 карточка
--
-- Сілтемелі материалдардың нобайы сыртқы қызметтен алынды, ал дискідегі
-- файлға негізделгендерде ондай көз жоқ. Бірақ PowerPoint пен Word
-- файлы - ZIP архиві: авторы «алдын ала көрініс сақтау» қосулы күйде
-- сақтаса, ішінде docProps/thumbnail.jpeg жатады, ол бірінші слайдтың
-- нақты суреті.
--
-- Қосымша бағдарлама қажет болмады - Python-ның zipfile модулімен
-- шығарылды да, media/cards/thumbs/ қалтасына сақталды.
--
--   sudo docker exec -i ustazon_db psql -U postgres -d ustazon \
--     < /opt/ustazon/UstazOn-backend/maintenance/22_apply_file_thumbnails.sql

BEGIN;

CREATE TEMP TABLE nobay_22 (card_id integer PRIMARY KEY, img_url text);

INSERT INTO nobay_22 (card_id, img_url) VALUES
    (47632, '/media/cards/thumbs/47632.jpeg'),
    (47457, '/media/cards/thumbs/47457.jpeg'),
    (47435, '/media/cards/thumbs/47435.jpeg'),
    (47399, '/media/cards/thumbs/47399.jpeg'),
    (46977, '/media/cards/thumbs/46977.jpeg'),
    (46976, '/media/cards/thumbs/46976.jpeg'),
    (44643, '/media/cards/thumbs/44643.jpeg'),
    (44641, '/media/cards/thumbs/44641.jpeg'),
    (44640, '/media/cards/thumbs/44640.jpeg'),
    (44592, '/media/cards/thumbs/44592.jpeg'),
    (44591, '/media/cards/thumbs/44591.jpeg'),
    (44589, '/media/cards/thumbs/44589.jpeg'),
    (44587, '/media/cards/thumbs/44587.jpeg');

INSERT INTO card_thumb_backup_17 (card_id, old_img_url)
SELECT c.id, c.img1_url FROM cards c JOIN nobay_22 n ON n.card_id = c.id
WHERE (c.img1_url IS NULL OR btrim(c.img1_url) = '' OR c.img1_url = 'None');

UPDATE cards c SET img1_url = n.img_url
FROM nobay_22 n WHERE c.id = n.card_id
  AND (c.img1_url IS NULL OR btrim(c.img1_url) = '' OR c.img1_url = 'None');

\echo '=== Каталогтағы қамту ==='
SELECT COUNT(*) AS korinetin,
       COUNT(*) FILTER (WHERE img1_url IS NOT NULL AND btrim(img1_url) <> '' AND img1_url <> 'None') AS sureti_bar
FROM cards c WHERE NOT EXISTS (SELECT 1 FROM card_issues i WHERE i.card_id = c.id);

COMMIT;
