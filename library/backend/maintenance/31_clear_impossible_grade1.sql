-- Физикадағы мүмкін емес «1-сынып» белгісін тазалау
--
-- Физика пәнінің 628 материалының 514-і 1-сынып болып тұр, ал физика
-- бастауыш сыныпта мүлде оқытылмайды. Үлгілері: «Гук заңы»,
-- «Гравитация және орбиталар», «Үйкеліс» - бәрі PhET симуляциясы,
-- 7-11 сыныпқа арналған.
--
-- Нақты сыныбын деректен білу мүмкін емес, сондықтан мәнін ЖОЯМЫЗ (1
-- деп қалдырмаймыз). Айырмасы маңызды: қазір 8-сынып мұғалімі сүзгенде
-- оларды таппайды әрі 1-сынып мұғаліміне олар орынсыз көрінеді. Бос
-- болса - барлық сынып сүзгісінде шығады, бұл ақиқатқа жақынырақ.
--
-- Басқа пәндерге тиіспейміз: Информатика мен Орыс тілінде де 1-сынып
-- көп, бірақ ол пәндер бастауышта оқытылады - қате екенін дәлелдей
-- алмаймыз.
--
--   sudo docker exec -i ustazon_db psql -U postgres -d ustazon \
--     < /opt/ustazon/UstazOn-backend/maintenance/31_clear_impossible_grade1.sql

BEGIN;

CREATE TEMP TABLE fizika_31 AS
SELECT DISTINCT c.id
FROM cards c
JOIN card_subject cs ON cs.card_id = c.id
WHERE cs.subject_id = 9 AND c.grade = 1
  AND NOT EXISTS (SELECT 1 FROM card_issues i WHERE i.card_id = c.id);

\echo '=== Тазаланатын карточка ==='
SELECT COUNT(*) AS sany FROM fizika_31;

INSERT INTO card_grade_backup_25 (card_id, old_grade, old_quarter)
SELECT c.id, c.grade, c.quarter FROM cards c JOIN fizika_31 f ON f.id = c.id
ON CONFLICT (card_id) DO NOTHING;

UPDATE cards c SET grade = NULL FROM fizika_31 f WHERE c.id = f.id AND c.grade = 1;

\echo '=== Физиканың сынып бойынша таралуы ==='
SELECT c.grade, COUNT(*) AS sany
FROM cards c JOIN card_subject cs ON cs.card_id=c.id
WHERE cs.subject_id = 9 AND NOT EXISTS (SELECT 1 FROM card_issues i WHERE i.card_id=c.id)
GROUP BY c.grade ORDER BY c.grade NULLS LAST;

COMMIT;
