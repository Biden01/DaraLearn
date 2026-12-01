-- DaraUstaz A2: раскладка 26 тыс. карточек библиотеки по предметам платформы и ступеням.
-- Пересчитываемый: можно запускать сколько угодно раз (psql -v ON_ERROR_STOP=1 --single-transaction).
-- Исходные данные Ustaz (card_subject, subjects, subject_card) не меняются — только производные поля.

-- 1. Предмет Ustaz -> предмет платформы. Сводные старые предметы (algebra,geometry / kaz,lit /
--    history_kaz,history_d) разводятся ниже по каждой карточке.
UPDATE subjects SET platform_slug = NULL, section = NULL, is_level = false;
UPDATE subjects s SET platform_slug = m.slug, section = m.section, is_level = m.is_level
  FROM (VALUES
    ('algebra,geometry', 'math', NULL, false),
    ('GEOM',             'math', 'geometry', false),
    ('phys',             'phys', NULL, false),
    ('chem',             'chem', NULL, false),
    ('bio',              'bio',  NULL, false),
    ('geo',              'geo',  NULL, false),
    ('info',             'it',   NULL, false),
    ('python',           'it',   'python', false),
    ('eng',              'eng',  NULL, false),
    ('rus',              'rus',  NULL, false),
    ('ҚАЗ',              'kaz',  NULL, false),
    ('ҚАЗ_17',           'kaz_lit', NULL, false),
    ('history_kaz',      'hist', NULL, false),
    ('history_d',        'world_hist', NULL, false),
    ('enbek',            'enbek', NULL, false),
    ('dene',             'dene', NULL, false),
    ('bala',             NULL,   NULL, true),
    ('bastau',           NULL,   NULL, true)
  ) AS m(code, slug, section, is_level)
 WHERE s.code = m.code;

-- 2. «Для всех предметов»: инструменты и платформы, привязанные к 8+ предметам сразу
UPDATE cards c SET for_all_subjects = (SELECT count(*) >= 8 FROM card_subject cs WHERE cs.card_id = c.id);

-- 3. Ступень: Балабақша (тип заведения или предмет) -> начальная (Бастауыш) -> по классу
UPDATE cards c SET level = CASE
    WHEN EXISTS (SELECT 1 FROM card_institution_type ci JOIN institution_types it ON it.id = ci.institution_type_id
                  WHERE ci.card_id = c.id AND it.name = 'Балабақша')
      OR (NOT c.for_all_subjects AND EXISTS (SELECT 1 FROM card_subject cs JOIN subjects s ON s.id = cs.subject_id
                  WHERE cs.card_id = c.id AND s.code = 'bala')) THEN 'preschool'
    WHEN NOT c.for_all_subjects AND EXISTS (SELECT 1 FROM card_subject cs JOIN subjects s ON s.id = cs.subject_id
                  WHERE cs.card_id = c.id AND s.code = 'bastau') THEN 'primary'
    WHEN c.grade BETWEEN 1 AND 4 THEN 'primary'
    WHEN c.grade BETWEEN 5 AND 9 THEN 'basic'
    WHEN c.grade BETWEEN 10 AND 11 THEN 'senior'
    ELSE NULL END;

-- 4. Предметы платформы для каждой карточки
TRUNCATE card_platform_subject;
-- 4a. прямое соответствие
INSERT INTO card_platform_subject (card_id, slug, section)
SELECT cs.card_id, s.platform_slug, max(s.section)
  FROM card_subject cs JOIN subjects s ON s.id = cs.subject_id JOIN cards c ON c.id = cs.card_id
 WHERE s.platform_slug IS NOT NULL AND NOT c.for_all_subjects
 GROUP BY cs.card_id, s.platform_slug
ON CONFLICT DO NOTHING;
-- 4b. «Қазақ тілі | әдебиеті» (kaz,lit): по полю subject_card; если там ничего — оба предмета
INSERT INTO card_platform_subject (card_id, slug)
SELECT c.id, x.slug
  FROM cards c JOIN card_subject cs ON cs.card_id = c.id JOIN subjects s ON s.id = cs.subject_id AND s.code = 'kaz,lit'
  CROSS JOIN LATERAL (VALUES ('kaz'), ('kaz_lit')) AS x(slug)
 WHERE NOT c.for_all_subjects
   AND NOT EXISTS (SELECT 1 FROM card_platform_subject p WHERE p.card_id = c.id AND p.slug IN ('kaz', 'kaz_lit'))
   AND (  (x.slug = 'kaz'     AND (coalesce(c.subject_card, '') ~ '(^|,)kaz(,|$)' OR coalesce(c.subject_card, '') !~ '(^|,)(kaz|lit)(,|$)'))
       OR (x.slug = 'kaz_lit' AND (coalesce(c.subject_card, '') ~ '(^|,)lit(,|$)' OR coalesce(c.subject_card, '') !~ '(^|,)(kaz|lit)(,|$)')))
ON CONFLICT DO NOTHING;
-- 4c. «Қазақстан тарихы» сводный (history_kaz,history_d): d_history -> всемирная, иначе Казахстан
INSERT INTO card_platform_subject (card_id, slug)
SELECT c.id, CASE WHEN coalesce(c.subject_card, '') ~ 'd_history' THEN 'world_hist' ELSE 'hist' END
  FROM cards c JOIN card_subject cs ON cs.card_id = c.id JOIN subjects s ON s.id = cs.subject_id AND s.code = 'history_kaz,history_d'
 WHERE NOT c.for_all_subjects
   AND NOT EXISTS (SELECT 1 FROM card_platform_subject p WHERE p.card_id = c.id AND p.slug IN ('hist', 'world_hist'))
ON CONFLICT DO NOTHING;

ANALYZE card_platform_subject;
ANALYZE cards;

-- 5. Отчёт
SELECT 'карточек всего' AS what, count(*) FROM cards
UNION ALL SELECT 'для всех предметов', count(*) FROM cards WHERE for_all_subjects
UNION ALL SELECT 'с предметом платформы', count(DISTINCT card_id) FROM card_platform_subject
UNION ALL SELECT 'только ступень (без предмета)', count(*) FROM cards c
   WHERE NOT for_all_subjects AND level IS NOT NULL AND NOT EXISTS (SELECT 1 FROM card_platform_subject p WHERE p.card_id = c.id)
UNION ALL SELECT 'без предмета и ступени', count(*) FROM cards c
   WHERE NOT for_all_subjects AND level IS NULL AND NOT EXISTS (SELECT 1 FROM card_platform_subject p WHERE p.card_id = c.id);
SELECT slug, count(*) FROM card_platform_subject GROUP BY 1 ORDER BY 2 DESC;
SELECT coalesce(level, '—') AS level, count(*) FROM cards GROUP BY 1 ORDER BY 2 DESC;
