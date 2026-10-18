-- Қайта сканерлеудің әсері - бір жолдық қорытынды (ТЕК ОҚИДЫ)
--
--   sudo docker exec -i ustazon_db psql -U postgres -d ustazon \
--     < /opt/ustazon/UstazOn-backend/maintenance/21b_rescan_effect_short.sql

WITH korinetin AS (
    SELECT c.* FROM cards c
    WHERE NOT EXISTS (SELECT 1 FROM card_issues i WHERE i.card_id = c.id)
),
belgi AS (
    SELECT
        (url IS NOT NULL AND btrim(url) <> '' AND url <> 'None' AND url ILIKE '%http%')               AS silteme_bar,
        (video1_url IS NOT NULL AND btrim(video1_url) <> '' AND video1_url <> 'None'
            AND video1_url ILIKE '%http%')                                                            AS video_silteme,
        (file_path IS NOT NULL AND btrim(file_path) <> '' AND file_path <> 'None')                    AS fail_bar
    FROM korinetin
)
SELECT
    COUNT(*)                                                      AS korinetin_barlygy,
    COUNT(*) FILTER (WHERE silteme_bar OR video_silteme)          AS silteme_arkyly_ashylady,
    COUNT(*) FILTER (WHERE NOT silteme_bar AND NOT video_silteme) AS tek_failga_tauelsiz,
    COUNT(*) FILTER (WHERE NOT silteme_bar AND NOT video_silteme AND fail_bar)      AS faily_tekserilui_tiis,
    COUNT(*) FILTER (WHERE NOT silteme_bar AND NOT video_silteme AND NOT fail_bar)  AS mulde_bos
FROM belgi;
