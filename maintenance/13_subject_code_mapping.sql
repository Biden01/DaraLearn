-- Пән кодтарының шатасуын түгендеу.
--
-- Мәселе: карточкалар біріктірілген пәндерге (kaz,lit / history_kaz,history_d)
-- байланған, ал ҚМЖ кодтары аралас - бірі біріктірілген, бірі бөлек
-- (ҚАЗ, ҚАЗ_17, geometry). Соның салдарынан:
--   - «Қазақ тілі» пәнін ашқан мұғалім 1 505 емес, 12 материал көреді;
--   - «Қазақ тілі | әдебиеті» пәнінің ҚМЖ беті мүлде бос.
--
-- Бұл сұрау қай жерде не жатқанын дәл көрсетеді. Тек ОҚИДЫ.
--
--   sudo docker exec -i ustazon_db psql -U postgres -d ustazon \
--     < /opt/ustazon/UstazOn-backend/maintenance/13_subject_code_mapping.sql

\echo '=== 1. Пәндер: коды, карточка саны, ҚМЖ саны ==='
SELECT
    s.id,
    s.code,
    s.name,
    (SELECT COUNT(*) FROM card_subject cs WHERE cs.subject_id = s.id)   AS karta,
    (SELECT COUNT(*) FROM qmj q WHERE q.code = s.code)                  AS qmj_dal_kod
FROM subjects s
ORDER BY karta DESC, s.id;

\echo '=== 2. ҚМЖ кодтарының таралуы (барлығы) ==='
SELECT
    q.code,
    COUNT(*) AS qmj_sany,
    (SELECT s.name FROM subjects s WHERE s.code = q.code LIMIT 1) AS sai_keletin_pan
FROM qmj q
GROUP BY q.code
ORDER BY qmj_sany DESC;

\echo '=== 3. Пәні жоқ ҚМЖ кодтары (ешқайда шықпайды) ==='
SELECT q.code, COUNT(*) AS qmj_sany
FROM qmj q
WHERE NOT EXISTS (SELECT 1 FROM subjects s WHERE s.code = q.code)
GROUP BY q.code
ORDER BY qmj_sany DESC;

\echo '=== 4. Карточкалардың subject_card өрісі (пән атауы жазылған ба) ==='
SELECT
    COALESCE(NULLIF(btrim(subject_card), ''), '(бос)') AS subject_card,
    COUNT(*) AS karta_sany
FROM cards
WHERE NOT EXISTS (SELECT 1 FROM card_issues i WHERE i.card_id = cards.id)
GROUP BY 1
ORDER BY karta_sany DESC
LIMIT 25;

\echo '=== 5. Бос пәндердегі 12 карточка - олар не ==='
SELECT c.id, c.window_id, LEFT(c.name, 50) AS atauy,
       (SELECT COUNT(*) FROM card_subject cs2 WHERE cs2.card_id = c.id) AS kanshа_pande
FROM cards c
JOIN card_subject cs ON cs.card_id = c.id
WHERE cs.subject_id = 16
ORDER BY c.id
LIMIT 15;
