-- Нақты дубликаттарды іздеу (ӨШІРМЕЙДІ, тек көрсетеді).
--
-- Атауы бірдей карточкалардың көбі - бөлек материалдар (мысалы әртүрлі
-- wordwall ойындары бір атаумен). Сондықтан дубликат деп МАЗМҰНЫ да
-- бірдейлерін ғана санаймыз: бөлім + атау + сілтеме + файл жолы.

WITH grouped AS (
    SELECT
        name,
        window_id,
        coalesce(url, '')       AS url_key,
        coalesce(file_path, '') AS file_key,
        count(*)                AS copies,
        min(id)                 AS keep_id,
        array_agg(id ORDER BY id) AS ids
    FROM cards
    GROUP BY name, window_id, coalesce(url, ''), coalesce(file_path, '')
    HAVING count(*) > 1
)
SELECT
    (SELECT count(*) FROM grouped)                  AS duplicate_groups,
    (SELECT sum(copies - 1) FROM grouped)           AS rows_to_delete;

-- Топтардың өзін көру (ең көп көшірмеден бастап):
WITH grouped AS (
    SELECT name, window_id, coalesce(url, '') AS url_key, coalesce(file_path, '') AS file_key,
           count(*) AS copies, min(id) AS keep_id, array_agg(id ORDER BY id) AS ids
    FROM cards
    GROUP BY name, window_id, coalesce(url, ''), coalesce(file_path, '')
    HAVING count(*) > 1
)
SELECT copies, keep_id, ids, left(name, 60) AS name, window_id
FROM grouped
ORDER BY copies DESC, keep_id
LIMIT 50;
