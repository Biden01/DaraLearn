-- Жарнамалық сурет қойылған карточкаларды тазалау - 5 карточка
--
-- Нобай жинағанда кейбір сайт `og:image` тегінде материалдың көрінісін
-- емес, өзінің жарнамалық карточкасын береді. Олардың бәрі 1200×630
-- өлшемді - бұл әлеуметтік желіге арналған стандарт өлшем.
--
--   34197  Wordwall-дың басты бет суреті
--   34200  Lumio логотипі
--   34914  Google Workspace жарнамасы
--   34919  emaze логотипі
--   47442  бөлісуге арналған жалпы сурет
--
-- Орнына карточка интерфейстегі өз түр мұқабасын көрсетеді.
--
--   sudo docker exec -i ustazon_db psql -U postgres -d ustazon \
--     < /opt/ustazon/UstazOn-backend/maintenance/27_drop_generic_thumbnails.sql

BEGIN;

\echo '=== Тазалау алдында ==='
SELECT id, LEFT(img1_url, 54) AS nobai FROM cards
WHERE id IN (34197, 34200, 34914, 34919, 47442) ORDER BY id;

UPDATE cards SET img1_url = NULL
WHERE id IN (34197, 34200, 34914, 34919, 47442);

\echo '=== Каталогтағы қамту ==='
SELECT COUNT(*) AS korinetin,
       COUNT(*) FILTER (WHERE img1_url IS NOT NULL AND btrim(img1_url) <> '' AND img1_url <> 'None') AS sureti_bar
FROM cards c WHERE NOT EXISTS (SELECT 1 FROM card_issues i WHERE i.card_id = c.id);

COMMIT;
