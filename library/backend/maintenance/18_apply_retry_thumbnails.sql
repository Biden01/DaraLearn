-- Қайталау жүрісінде табылған нобайлар - 26 карточка
--
-- 17-ші скриптте 15 012 карточка нобай алды, 692-і алмай қалды. Қалғанын
-- шыдамдырақ (ұзағырақ күту, 5 реттік қайталау) қайта жинағанда осы
-- 26-і табылды.
--
--   sudo docker exec -i ustazon_db psql -U postgres -d ustazon \
--     < /opt/ustazon/UstazOn-backend/maintenance/18_apply_retry_thumbnails.sql

BEGIN;

CREATE TEMP TABLE nobay_18 (card_id integer PRIMARY KEY, img_url text);

INSERT INTO nobay_18 (card_id, img_url) VALUES
    (24524, 'https://learningapps.org/appicons/3/38047500.png?large'),
    (24553, 'https://learningapps.org/appicons/2/29981909.png?large'),
    (31884, 'https://learningapps.org/appicons/3/38035009.png?large'),
    (32080, 'https://learningapps.org/appicons/3/38149953.png?large'),
    (32159, 'https://learningapps.org/appicons/3/38217898.png?large'),
    (32392, 'https://learningapps.org/appicons/2/26494134.png?large'),
    (32413, 'https://learningapps.org/appicons/2/28312656.png?large'),
    (32393, 'https://learningapps.org/appicons/1/15093997.png?large'),
    (32414, 'https://learningapps.org/appicons/1/17570462.png?large'),
    (32427, 'https://learningapps.org/appicons/2/21279429.png?large'),
    (32415, 'https://learningapps.org/appicons/2/27912029.png?large'),
    (32428, 'https://learningapps.org/appicons/2/25758092.png?large'),
    (32433, 'https://learningapps.org/appicons/2/29075966.png?large'),
    (32460, 'https://learningapps.org/appicons/3/38879336.png?large'),
    (32471, 'https://learningapps.org/appicons/3/38993424.png?large'),
    (32475, 'https://learningapps.org/appicons/3/37230898.png?large'),
    (34197, 'https://app.cdn.wordwall.net/static/content/images/homepage/open-graph.2fplfla-ukiy5gtfwljuitw2.png'),
    (34200, 'https://www.smarttech.com/lumio/-/media/project/smart/lumio/branding/lumio-branded-card.jpg?rev=2e81912e50a04b1f9f06c4648624ab9d'),
    (34914, 'https://lh3.googleusercontent.com/NWJ-TTrbH7qQ5BkDUAUgky3qh2LGc7v1K8e7n1kZw22se77RRmRR7zVM6vLuGd4vjbuig5NmjtoivPEUfDx-kY8YU8pMoUGG2xxa8g=w1200-e365'),
    (34919, 'https://www.emaze.com/assets/img/og-emaze.png'),
    (40668, 'https://screens.cdn.wordwall.net/800/3a7a687cc60440bdb7b6b4aaa49d6901_0'),
    (44549, 'https://screens.cdn.wordwall.net/800/9347350d6aa548df8defa7f9f428bb36_0'),
    (46988, 'https://screens.cdn.wordwall.net/800/3b956140cdc5411e80f296a4a553ad14_0'),
    (46989, 'https://screens.cdn.wordwall.net/800/d3c9299d9e0448beb998f1685823ad5d_0'),
    (46990, 'https://screens.cdn.wordwall.net/800/3f4cc6de3ef24656a37e0664d9b0a9b3_0'),
    (47442, 'https://47gp61txie.execute-api.us-east-2.amazonaws.com/share/601315/2208419');

INSERT INTO card_thumb_backup_17 (card_id, old_img_url)
SELECT c.id, c.img1_url FROM cards c JOIN nobay_18 n ON n.card_id = c.id
WHERE (c.img1_url IS NULL OR btrim(c.img1_url) = '' OR c.img1_url = 'None');

UPDATE cards c SET img1_url = n.img_url
FROM nobay_18 n WHERE c.id = n.card_id
  AND (c.img1_url IS NULL OR btrim(c.img1_url) = '' OR c.img1_url = 'None');

\echo '=== Суреті бар карточкалар ==='
SELECT COUNT(*) AS sureti_bar FROM cards
WHERE img1_url IS NOT NULL AND btrim(img1_url) <> '' AND img1_url <> 'None';

COMMIT;
