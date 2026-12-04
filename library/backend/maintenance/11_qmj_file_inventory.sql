-- ҚМЖ файл жолдарының түгендеуі
--
-- 10-аудит 2 353 ҚМЖ-да file өрісі толтырылғанын көрсетті. Бірақ жолдар екі
-- түрлі: `uploads/documents/<uuid>` (жаңа бэкендте жүктелген, дискіде БАР)
-- және `files/qmj/<аты>` (ескі Django кезеңінен, дискіде ЖОҚ - сол кездегі
-- media қалтасы бұл серверге көшірілмеген).
--
-- Бұл сұрау қайсысы қанша екенін және шынымен жүктеуге жарайтындарын
-- көрсетеді. Тек ОҚИДЫ.
--
--   sudo docker exec -i ustazon_db psql -U postgres -d ustazon \
--     < /opt/ustazon/UstazOn-backend/maintenance/11_qmj_file_inventory.sql

\echo '=== 1. Жол пішіні бойынша бөлу ==='
SELECT
    CASE
        WHEN file LIKE 'uploads/%' THEN 'uploads/ (дискіде бар)'
        WHEN file LIKE 'files/qmj/%' THEN 'files/qmj/ (ескі, дискіде жоқ)'
        WHEN file LIKE 'http%' THEN 'сыртқы сілтеме'
        ELSE 'өзге пішін'
    END AS zhol_pishini,
    COUNT(*) AS sany,
    COUNT(DISTINCT file) AS biregey_fail
FROM qmj
WHERE file IS NOT NULL AND file <> '' AND file <> 'None'
GROUP BY 1
ORDER BY sany DESC;

\echo '=== 2. uploads/ жолдарының толық тізімі (жүктелетіндер) ==='
SELECT id, grade, quarter, code, LEFT(title, 45) AS tagyryp, file
FROM qmj
WHERE file LIKE 'uploads/%'
ORDER BY id;

\echo '=== 3. «Өзге пішін» болса - қандай екенін көрейік ==='
SELECT LEFT(file, 60) AS ulgi, COUNT(*) AS sany
FROM qmj
WHERE file IS NOT NULL AND file <> '' AND file <> 'None'
  AND file NOT LIKE 'uploads/%'
  AND file NOT LIKE 'files/qmj/%'
  AND file NOT LIKE 'http%'
GROUP BY 1
ORDER BY sany DESC
LIMIT 20;

\echo '=== 4. Қорытынды: пайдаланушы бүгін нені жүктей алады ==='
SELECT
    COUNT(*) FILTER (WHERE file LIKE 'uploads/%')                      AS zhuktelmeli,
    COUNT(*) FILTER (WHERE file LIKE 'files/qmj/%')                    AS zhogalgan,
    COUNT(*) FILTER (WHERE file IS NULL OR file = '' OR file = 'None') AS failsyz
FROM qmj;
