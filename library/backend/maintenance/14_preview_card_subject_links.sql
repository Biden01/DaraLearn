-- «Қазақ тілі» мен «Қазақ әдебиеті» пәндерін толтыру - АЛДЫН АЛА ҚАРАУ
--
-- Жағдай: бұл екі пәнде 12-ден ғана карточка бар, ал ол 12-уі - барлық
-- 20 пәнге бірдей тіркелген «ЖИ 0-ден бастап» сабақтары. Яғни мұғалім
-- «Қазақ тілі» дегенді басса, өз пәнінен бірде-бір материал көрмейді.
--
-- Шешімнің кілті: cards.subject_card бағанында ұсақ кодтар сақталған
-- ('kaz' - 576 карточка, 'lit' - 820). Олар card_subject кестесінде тек
-- біріктірілген «Қазақ тілі | әдебиеті» пәніне (id 4) байланған.
--
-- Бұл файл ЕШТЕҢЕ ӨЗГЕРТПЕЙДІ - тек не қосылатынын көрсетеді.
--
--   sudo docker exec -i ustazon_db psql -U postgres -d ustazon \
--     < /opt/ustazon/UstazOn-backend/maintenance/14_preview_card_subject_links.sql

\echo '=== 1. Қазір қалай ==='
SELECT s.id, s.name, COUNT(cs.card_id) AS karta
FROM subjects s
LEFT JOIN card_subject cs ON cs.subject_id = s.id
WHERE s.id IN (4, 16, 17)
GROUP BY s.id, s.name
ORDER BY s.id;

\echo '=== 2. Қосылатын байланыстар саны ==='
SELECT 'Қазақ тілі (16) ← subject_card=kaz' AS amal, COUNT(*) AS kosylady
FROM cards c
WHERE btrim(c.subject_card) = 'kaz'
  AND NOT EXISTS (SELECT 1 FROM card_subject cs WHERE cs.card_id = c.id AND cs.subject_id = 16)
UNION ALL
SELECT 'Қазақ әдебиеті (17) ← subject_card=lit', COUNT(*)
FROM cards c
WHERE btrim(c.subject_card) = 'lit'
  AND NOT EXISTS (SELECT 1 FROM card_subject cs WHERE cs.card_id = c.id AND cs.subject_id = 17);

\echo '=== 3. Олардың қаншасы сау (ақаулы емес) ==='
SELECT
    btrim(c.subject_card) AS kod,
    COUNT(*) AS barlygy,
    COUNT(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM card_issues i WHERE i.card_id = c.id)) AS katalogta_korinetin
FROM cards c
WHERE btrim(c.subject_card) IN ('kaz', 'lit')
GROUP BY 1;

\echo '=== 4. Үлгі: қосылатын карточкалардың 10-ы ==='
SELECT c.id, btrim(c.subject_card) AS kod, c.window_id, c.grade, LEFT(c.name, 48) AS atauy
FROM cards c
WHERE btrim(c.subject_card) IN ('kaz', 'lit')
  AND NOT EXISTS (SELECT 1 FROM card_issues i WHERE i.card_id = c.id)
ORDER BY c.id
LIMIT 10;

\echo '=== 5. Бұл карточкалар қазір қай пәндерге байланған ==='
SELECT s.id, s.name, COUNT(*) AS karta
FROM cards c
JOIN card_subject cs ON cs.card_id = c.id
JOIN subjects s ON s.id = cs.subject_id
WHERE btrim(c.subject_card) IN ('kaz', 'lit')
GROUP BY s.id, s.name
ORDER BY karta DESC;
