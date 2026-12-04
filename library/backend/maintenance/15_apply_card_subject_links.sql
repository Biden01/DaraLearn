-- «Қазақ тілі» (16) мен «Қазақ әдебиеті» (17) пәндерін толтыру - ҚОЛДАНУ
--
-- 14-сұрау көрсеткені: бұл екі пәнде 12-ден ғана карточка, ал ол 12-уі
-- барлық 20 пәнге бірдей тіркелген «ЖИ 0-ден бастап» сабақтары. Шын
-- карточкалар бар, бірақ card_subject кестесінде тек біріктірілген
-- «Қазақ тілі | әдебиеті» пәніне (id 4) байланған:
--
--     kaz  - 1 950 карточка (576-сы сау, қалғаны файлсыз деп жасырылған)
--     lit  - 1 155 карточка (820-сы сау)
--
-- Бұл скрипт card_subject кестесіне 3 104 жол қосады. Біріктірілген
-- пәннен ЕШТЕҢЕ АЛЫНБАЙДЫ - ол бұрынғыдай екеуін де көрсете береді.
-- Ақаулы карточкалар да байланады: олар card_issues арқылы жасырылып
-- тұр, ал файлдары табылса өздігінен көрінеді.
--
-- Қосылған жолдар card_subject_added_15 кестесіне жазылады, сондықтан
-- өзгерісті толық қайтаруға болады (төменде).
--
--   sudo docker exec -i ustazon_db psql -U postgres -d ustazon \
--     < /opt/ustazon/UstazOn-backend/maintenance/15_apply_card_subject_links.sql

BEGIN;

CREATE TABLE IF NOT EXISTS card_subject_added_15 (
    card_id     integer NOT NULL,
    subject_id  integer NOT NULL,
    added_at    timestamp NOT NULL DEFAULT now()
);

\echo '=== Қосу алдындағы күй ==='
SELECT s.id, s.name, COUNT(cs.card_id) AS karta
FROM subjects s LEFT JOIN card_subject cs ON cs.subject_id = s.id
WHERE s.id IN (4, 16, 17) GROUP BY s.id, s.name ORDER BY s.id;

-- Қазақ тілі
WITH qosylatyn AS (
    SELECT c.id AS card_id, 16 AS subject_id
    FROM cards c
    WHERE btrim(c.subject_card) = 'kaz'
      AND NOT EXISTS (
          SELECT 1 FROM card_subject cs
          WHERE cs.card_id = c.id AND cs.subject_id = 16
      )
), engizildi AS (
    INSERT INTO card_subject (card_id, subject_id)
    SELECT card_id, subject_id FROM qosylatyn
    RETURNING card_id, subject_id
)
INSERT INTO card_subject_added_15 (card_id, subject_id)
SELECT card_id, subject_id FROM engizildi;

-- Қазақ әдебиеті
WITH qosylatyn AS (
    SELECT c.id AS card_id, 17 AS subject_id
    FROM cards c
    WHERE btrim(c.subject_card) = 'lit'
      AND NOT EXISTS (
          SELECT 1 FROM card_subject cs
          WHERE cs.card_id = c.id AND cs.subject_id = 17
      )
), engizildi AS (
    INSERT INTO card_subject (card_id, subject_id)
    SELECT card_id, subject_id FROM qosylatyn
    RETURNING card_id, subject_id
)
INSERT INTO card_subject_added_15 (card_id, subject_id)
SELECT card_id, subject_id FROM engizildi;

\echo '=== Қосылған жолдар ==='
SELECT subject_id, COUNT(*) AS qosyldy
FROM card_subject_added_15 GROUP BY subject_id ORDER BY subject_id;

\echo '=== Қосудан кейінгі күй ==='
SELECT s.id, s.name,
       COUNT(cs.card_id) AS barlyk_karta,
       COUNT(cs.card_id) FILTER (
           WHERE NOT EXISTS (SELECT 1 FROM card_issues i WHERE i.card_id = cs.card_id)
       ) AS katalogta_korinetin
FROM subjects s LEFT JOIN card_subject cs ON cs.subject_id = s.id
WHERE s.id IN (4, 16, 17) GROUP BY s.id, s.name ORDER BY s.id;

COMMIT;

-- ─────────────────────────────────────────────────────────────────────
-- ҚАЙТАРУ (қажет болса, осы үш жолды бөлек орындаңыз):
--
--   DELETE FROM card_subject cs
--   USING card_subject_added_15 a
--   WHERE cs.card_id = a.card_id AND cs.subject_id = a.subject_id;
--   DROP TABLE card_subject_added_15;
-- ─────────────────────────────────────────────────────────────────────
