-- Қос файл кеңейтімі бар атаулар («...индукция.docx.pdf» -> «...индукция»).
-- 01-файл бір ғана кеңейтімді алып тастайды, сондықтан қосарланғанда
-- соңғысы қалып қояды. Цикл арқылы қалғанын да тазалаймыз.

BEGIN;

DO $$
DECLARE
    affected integer;
BEGIN
    LOOP
        UPDATE cards
           SET name = btrim(regexp_replace(
                   name, '\.(pdf|docx?|pptx?|xlsx?|jpe?g|png|zip|rar|mp4)\s*$', '', 'i')),
               updated_at = now()
         WHERE name ~* '\.(pdf|docx?|pptx?|xlsx?|jpe?g|png|zip|rar|mp4)\s*$';

        GET DIAGNOSTICS affected = ROW_COUNT;
        EXIT WHEN affected = 0;
    END LOOP;
END $$;

SELECT count(*) AS still_with_extension
  FROM cards
 WHERE name ~* '\.(pdf|docx?|pptx?|xlsx?|jpe?g|png|zip|rar|mp4)\s*$';

COMMIT;
