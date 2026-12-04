-- Жарамсыз сынып/тоқсан мәндерін тазалау.
-- Ескі базадан көшкен деректерде quarter өрісіне жыл жазылған жағдайлар бар
-- (1986, 1991, 2030…), сондай-ақ 5-20 аралығындағы мәндер. Сынып 1-11,
-- тоқсан 1-4 болуы керек; қалғаны - қате енгізу, оны NULL-ға айналдырамыз
-- (жалған деректі сақтағаннан гөрі "белгісіз" дұрыс).

BEGIN;

-- Қанша жазба өзгеретінін алдын ала көрсетеді
SELECT 'grade' AS field, count(*) FROM cards WHERE grade IS NOT NULL AND (grade < 1 OR grade > 11)
UNION ALL
SELECT 'quarter', count(*) FROM cards WHERE quarter IS NOT NULL AND (quarter < 1 OR quarter > 4);

UPDATE cards SET grade = NULL, updated_at = now()
 WHERE grade IS NOT NULL AND (grade < 1 OR grade > 11);

UPDATE cards SET quarter = NULL, updated_at = now()
 WHERE quarter IS NOT NULL AND (quarter < 1 OR quarter > 4);

COMMIT;
