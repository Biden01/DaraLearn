-- Платформаның жалпы жағдайы: бір шақыруда негізгі сандар.
-- Тек ОҚИДЫ, ештеңе өзгертпейді.
--
--   sudo docker exec -i ustazon_db psql -U postgres -d ustazon \
--     < /opt/ustazon/UstazOn-backend/maintenance/12_platform_status.sql

\echo '=== 1. ПАЙДАЛАНУШЫЛАР ==='
SELECT
    COUNT(*)                                        AS barlygy,
    COUNT(*) FILTER (WHERE is_active)               AS belsendi,
    COUNT(*) FILTER (WHERE is_admin)                AS admin,
    COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '7 days')  AS son_7_kun,
    COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '30 days') AS son_30_kun
FROM users;

\echo '=== 2. ЖАЗЫЛЫМДАР (ақша түсетін арна) ==='
SELECT COUNT(*) AS barlyk_zhazylym FROM subscriptions;

\echo '=== 3. МАТЕРИАЛДАР ==='
SELECT
    (SELECT COUNT(*) FROM cards)                                  AS barlyk_karta,
    (SELECT COUNT(DISTINCT card_id) FROM card_issues)             AS akauly_zhasyrylgan,
    (SELECT COUNT(*) FROM cards)
      - (SELECT COUNT(DISTINCT card_id) FROM card_issues)         AS katalogta_korinetin;

\echo '=== 4. Ақау түрлері ==='
SELECT issue_type, COUNT(*) AS sany
FROM card_issues
GROUP BY issue_type
ORDER BY sany DESC;

\echo '=== 5. Пән бойынша көрінетін материалдар (топ 10) ==='
SELECT s.name AS pan, COUNT(*) AS sany
FROM cards c
JOIN card_subject cs ON cs.card_id = c.id
JOIN subjects s ON s.id = cs.subject_id
WHERE NOT EXISTS (SELECT 1 FROM card_issues i WHERE i.card_id = c.id)
GROUP BY s.name
ORDER BY sany DESC
LIMIT 10;

\echo '=== 6. ҚМЖ мен ТЕСТТЕР ==='
SELECT
    (SELECT COUNT(*) FROM qmj)                                        AS qmj_barlygy,
    (SELECT COUNT(*) FROM qmj WHERE file LIKE 'uploads/%')            AS qmj_zhuktelmeli,
    (SELECT COUNT(*) FROM tests)                                      AS test_barlygy;

\echo '=== 7. ҚҰПИЯСӨЗ ҚАЛПЫНА КЕЛТІРУ КЕЗЕГІ ==='
SELECT status, COUNT(*) AS sany
FROM password_reset_requests
GROUP BY status
ORDER BY sany DESC;

\echo '=== 8. БЕЛСЕНДІЛІК: соңғы 14 күнде тіркелгендер ==='
SELECT DATE(created_at) AS kuni, COUNT(*) AS tirkelgen
FROM users
WHERE created_at > NOW() - INTERVAL '14 days'
GROUP BY 1
ORDER BY 1 DESC;
