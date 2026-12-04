-- Әр пәнге өз мұқабасын қою
--
-- Каталогтағы 17 пәннің бәрі БІР Freepik сілтемесіне - балабақша
-- тәрбиешісінің суретіне - қарап тұрған. Математикаға да, Химияға да сол
-- сурет. Оның үстіне ол сыртқы hotlink: дәл сондай сілтемелер нобайларда
-- қалай сынғыш болғанын жаңа ғана көрдік, әрі лицензиясы бұлыңғыр.
--
-- Сондықтан әр пәнге SVG өзіміз салдық: media/subject/generated/ ішінде
-- жатыр, өлшемі 1 КБ-тан аз, кез келген экранда анық, түстері бренд
-- палитрасымен үйлеседі әрі ешқашан жоғалмайды.
--
-- Ескі сілтеме hero_image_url өрісінде сақталады - ештеңе жойылмайды.
--
--   sudo docker exec -i ustazon_db psql -U postgres -d ustazon \
--     < /opt/ustazon/UstazOn-backend/maintenance/33_subject_artwork.sql

BEGIN;

CREATE TEMP TABLE suret_33 (code text PRIMARY KEY, img text);

INSERT INTO suret_33 (code, img) VALUES
    ('bala', '/media/subject/generated/bala.svg'),
    ('bastau', '/media/subject/generated/bastau.svg'),
    ('algebra,geometry', '/media/subject/generated/algebra_geometry.svg'),
    ('kaz,lit', '/media/subject/generated/kaz_lit.svg'),
    ('history_kaz,history_d', '/media/subject/generated/history_kaz_history_d.svg'),
    ('bio', '/media/subject/generated/bio.svg'),
    ('info', '/media/subject/generated/info.svg'),
    ('phys', '/media/subject/generated/phys.svg'),
    ('chem', '/media/subject/generated/chem.svg'),
    ('rus', '/media/subject/generated/rus.svg'),
    ('eng', '/media/subject/generated/eng.svg'),
    ('enbek', '/media/subject/generated/enbek.svg'),
    ('GEOM', '/media/subject/generated/GEOM.svg'),
    ('ҚАЗ', '/media/subject/generated/ҚАЗ.svg'),
    ('ҚАЗ_17', '/media/subject/generated/ҚАЗ_17.svg'),
    ('history_kaz', '/media/subject/generated/history_kaz.svg'),
    ('history_d', '/media/subject/generated/history_d.svg');

\echo '=== Қою алдында: бірегей сурет саны ==='
SELECT COUNT(DISTINCT image_url) AS biregey FROM subjects;

UPDATE subjects s SET image_url = t.img FROM suret_33 t WHERE s.code = t.code;

\echo '=== Қойылғаннан кейін ==='
SELECT COUNT(DISTINCT image_url) AS biregey FROM subjects;

SELECT code, name, image_url FROM subjects WHERE is_visible ORDER BY id;

COMMIT;
