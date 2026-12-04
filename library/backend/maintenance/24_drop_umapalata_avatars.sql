-- umapalata аватарларын нобай ретінде қолданудан бас тарту
--
-- 17-скрипт 865 umapalata карточкасына нобай қойды. Кейін анықталды:
-- ол карточкалардың url өрісінде <a href='...game.html?idGames=158396'>
-- <img src='.../templates/AER/avatar/av01.jpg'></a> деген тег тұр, яғни
-- нақты материал href-те, ал src - шаблонның белгішесі. Мен src-ті
-- алғанмын.
--
-- Нәтижесінде екі кемшілік:
--   • сурет 50×50 пиксель - карточка өлшеміне созылса танылмайды;
--   • бірегейі небәрі 10 - әр сурет ~86 карточкада қайталанады.
--
-- Бұл Educaplay-дегі жағдаймен бірдей (сайттың жалпы логотипі), ал оны
-- әдейі алмаған едік. Дәйектілік үшін мұнда да алып тастаймыз: карточка
-- интерфейстегі өз түр мұқабасын көрсетеді, ол анық әрі өрнегі ауысып
-- отырады.
--
-- Материалдың өзі зақымданбайды: 865 карточканың 835-і бөлек ойынға
-- сілтейді, олар бұрынғыдай ашыла береді.
--
--   sudo docker exec -i ustazon_db psql -U postgres -d ustazon \
--     < /opt/ustazon/UstazOn-backend/maintenance/24_drop_umapalata_avatars.sql

BEGIN;

\echo '=== Алып тастау алдында ==='
SELECT COUNT(*) AS avatar_nobai FROM cards WHERE img1_url ILIKE '%umapalata%avatar%';

UPDATE cards SET img1_url = NULL WHERE img1_url ILIKE '%umapalata%avatar%';

DELETE FROM card_thumb_backup_17 b
WHERE NOT EXISTS (SELECT 1 FROM cards c WHERE c.id = b.card_id AND c.img1_url IS NOT NULL)
  AND b.old_img_url IS NULL
  AND EXISTS (SELECT 1 FROM cards c WHERE c.id = b.card_id AND c.img1_url IS NULL);

\echo '=== Каталогтағы қамту ==='
SELECT COUNT(*) AS korinetin,
       COUNT(*) FILTER (WHERE img1_url IS NOT NULL AND btrim(img1_url) <> '' AND img1_url <> 'None') AS sureti_bar
FROM cards c WHERE NOT EXISTS (SELECT 1 FROM card_issues i WHERE i.card_id = c.id);

COMMIT;
