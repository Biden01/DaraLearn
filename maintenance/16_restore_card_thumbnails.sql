-- Карточка нобайларын қалпына келтіру
--
-- Ескі Django базасында (backend_old/db.sqlite3) 23 829 карточкада img1
-- өрісі толтырылған, бірақ олардың 23 736-сы жергілікті файлға сілтейді,
-- ал ол файлдар бұл серверге көшірілмеген (дискіде небәрі 61-і бар).
--
-- Ал 93-еуі сыртқы CDN-де жатыр (wordwallscreens.azureedge.net) және
-- бүгін тексергенде бәрі де 200 қайтарды. Көшу кезінде олар жаңа базаға
-- тасылмай қалған: өндірісте cards.img1_url бос тұр.
--
-- Ескі және жаңа базадағы карточка id-лары бірдей (10 карточкада атауы
-- бойынша тексерілді), сондықтан тікелей id арқылы жаңартамыз.
--
-- Бұрыннан суреті бар карточкаға тиіспейді.
--
--   sudo docker exec -i ustazon_db psql -U postgres -d ustazon \
--     < /opt/ustazon/UstazOn-backend/maintenance/16_restore_card_thumbnails.sql

BEGIN;

CREATE TEMP TABLE nobay_16 (card_id integer PRIMARY KEY, img_url text);

INSERT INTO nobay_16 (card_id, img_url) VALUES
    (20306, 'https://wordwallscreens.azureedge.net/400/f60668691b744128bebcee9df15ff193_1'),
    (20307, 'https://wordwallscreens.azureedge.net/400/fe8f75bb6b6448189fd011a979723ed8_51'),
    (20308, 'https://wordwallscreens.azureedge.net/400/603e23da7be64f5c964902c5fba9bd03_0'),
    (20309, 'https://wordwallscreens.azureedge.net/400/d94fcf2f24be49628938f14f3c0b44c9_0'),
    (20310, 'https://wordwallscreens.azureedge.net/400/9b2dca9f48044738a20683698e371596_0'),
    (20311, 'https://wordwallscreens.azureedge.net/400/cffec049079b4db0b78e71df1906ca86_59'),
    (20312, 'https://wordwallscreens.azureedge.net/400/90829eaf1d9b4138b07f99743859d9d0_23b'),
    (20313, 'https://wordwallscreens.azureedge.net/400/50e906b9a57f4cfa8e7641f3a32009df_46'),
    (20314, 'https://wordwallscreens.azureedge.net/400/68f7125bd5cb4a76a01f9ecb4ac9c7ea_0'),
    (20315, 'https://wordwallscreens.azureedge.net/400/99ff84a03a2d46bbae840191de0d92d9_0'),
    (20316, 'https://wordwallscreens.azureedge.net/400/2df1f372e0814d32ae1159ba00bc5259_0'),
    (20317, 'https://wordwallscreens.azureedge.net/400/37024b4269c94f4fb34e71922cfa9f50_0'),
    (20318, 'https://wordwallscreens.azureedge.net/400/db30a0b5519e4bdcaece4787ab8b8fa7'),
    (20319, 'https://wordwallscreens.azureedge.net/400/2f56e5a1b6274ff6b83efc9c7c95c732_0'),
    (20320, 'https://wordwallscreens.azureedge.net/400/b1b4ce51f0a14efcba8ac8dbabbf96f3_0'),
    (20321, 'https://wordwallscreens.azureedge.net/400/9b88316e14314080936d4edec6655089_0'),
    (20322, 'https://wordwallscreens.azureedge.net/400/cd70e717fe6d4ff5915f6d2da06b3642_0'),
    (20323, 'https://wordwallscreens.azureedge.net/400/ef12e52d6d1a472ea457508b449b6b6a'),
    (20324, 'https://wordwallscreens.azureedge.net/400/503bee332af54b12854fabd843a2998e_0'),
    (20325, 'https://wordwallscreens.azureedge.net/400/44844438f8cb470fb586097b0181cd51'),
    (20326, 'https://wordwallscreens.azureedge.net/400/8222b5acac4b439db5026a0d6f0cb049'),
    (20327, 'https://wordwallscreens.azureedge.net/400/8e7fa217c0c248d18fb2e23099f4ef99_0'),
    (20328, 'https://wordwallscreens.azureedge.net/400/b4ec9200b73f442fa4443e1c68ad5d41_0'),
    (20329, 'https://wordwallscreens.azureedge.net/400/8e4223744d7f41599d7036d1ce6e1d7b'),
    (20330, 'https://wordwallscreens.azureedge.net/400/d63b99e125274049ac9122ae4f2b1a44'),
    (20331, 'https://wordwallscreens.azureedge.net/400/32cd9c3436d542019f3eee448d2816a6_55'),
    (20332, 'https://wordwallscreens.azureedge.net/400/4ebf5aa60f20441b9a572c235cc46122_41'),
    (20333, 'https://wordwallscreens.azureedge.net/400/bc081013787d41d3ab9faf7b79ab76a8_0'),
    (20334, 'https://wordwallscreens.azureedge.net/400/385ebd86bf84484bac0a623ba1684845_58'),
    (20335, 'https://wordwallscreens.azureedge.net/400/8bcbf6396cfe40f5a5d91fe2d84d719a_0'),
    (20336, 'https://wordwallscreens.azureedge.net/400/03372a262aee476c8129e1fa3420f3b4'),
    (20337, 'https://wordwallscreens.azureedge.net/400/9c2dd082b65e49f88094b90150bb705b_0'),
    (20338, 'https://wordwallscreens.azureedge.net/400/ed9e64aa4af34979afb2e5015a1f1710_23b'),
    (20339, 'https://wordwallscreens.azureedge.net/400/8db05d2a64f44f41a67acbe488182143_23b'),
    (20340, 'https://wordwallscreens.azureedge.net/400/7bd0a17425e943159968cdc920f275c0_23b'),
    (20341, 'https://wordwallscreens.azureedge.net/400/71fd0d4d87904653ac4d95f9cf329158_0'),
    (20342, 'https://wordwallscreens.azureedge.net/400/6ee1b9f7045f43899840a4c0db11a14e_0'),
    (20343, 'https://wordwallscreens.azureedge.net/400/a5eb39f6c1aa4780999e19fca535319a_0'),
    (20344, 'https://wordwallscreens.azureedge.net/400/993ad5328ffd40619bb0db6c917390fb_0'),
    (20345, 'https://wordwallscreens.azureedge.net/400/c2e3b408dca74bdc9238a3c1bb0999de_0'),
    (20346, 'https://wordwallscreens.azureedge.net/400/723f8d45a9f747b588258388154d207d_6'),
    (20347, 'https://wordwallscreens.azureedge.net/400/1711b662cf5e43cf815e3b60e572ab3c_0'),
    (20348, 'https://wordwallscreens.azureedge.net/400/0efe82123f8c4a6eac5e01531717a510_55'),
    (20349, 'https://wordwallscreens.azureedge.net/400/68eaefeb424148f5966afc9b2bfee0d8_23b'),
    (20350, 'https://wordwallscreens.azureedge.net/400/129d4c4ad8a145d4af2af5d16c512693_23b'),
    (20351, 'https://wordwallscreens.azureedge.net/400/129d4c4ad8a145d4af2af5d16c512693_23b'),
    (20352, 'https://wordwallscreens.azureedge.net/400/1d5b2e9cfc4745f0b5a7f70344e310b5_23b'),
    (20353, 'https://wordwallscreens.azureedge.net/400/1ab71d49c1284975a1720ea8ec3f8e58_23b'),
    (20354, 'https://wordwallscreens.azureedge.net/400/f2052e66e8914cd1b115ba85c8ca90cb_49'),
    (20355, 'https://wordwallscreens.azureedge.net/400/04c26ca04d7f46b99ab84d63346a00b9_0'),
    (20356, 'https://wordwallscreens.azureedge.net/400/333f5e313c774d57a52fc5d838461d1c_6'),
    (20357, 'https://wordwallscreens.azureedge.net/400/db80ccf944844f1295353195f99babbf_0'),
    (20358, 'https://wordwallscreens.azureedge.net/400/1741f8aa1aaa40f4b6f7411cfe8cac27_0'),
    (20359, 'https://wordwallscreens.azureedge.net/400/6881a59f6ef24aa7a9cbb2a7b8c5032d_46'),
    (20360, 'https://wordwallscreens.azureedge.net/400/bf57e3a52a4b4227a50590db90689f9d_0'),
    (20361, 'https://wordwallscreens.azureedge.net/400/d4b5056ae9dd43a1ad280223987cb3ff_23b'),
    (20362, 'https://wordwallscreens.azureedge.net/400/68eaefeb424148f5966afc9b2bfee0d8_23b'),
    (20363, 'https://wordwallscreens.azureedge.net/400/cdfb07eb6cbf42a1a6b7349d172ac252_0'),
    (20364, 'https://wordwallscreens.azureedge.net/400/6343df2fe1814e45867bf5f97a6dd8b0_0'),
    (20365, 'https://wordwallscreens.azureedge.net/400/cb8b2210e236463b9750f7c283e9413d_23b'),
    (20366, 'https://wordwallscreens.azureedge.net/400/7e68f3152a744db9b0a9008d9c0aaac7_0'),
    (20367, 'https://wordwallscreens.azureedge.net/400/ad174dfc994846a99fa572c01de8b9ad_0'),
    (20368, 'https://wordwallscreens.azureedge.net/400/2b0a857bda064147afdb4233f1190e7b_0'),
    (20369, 'https://wordwallscreens.azureedge.net/400/be27044eed0840c592ca7602745cb234_0'),
    (20370, 'https://wordwallscreens.azureedge.net/400/32a8d7095fb34ea0855ea6c8ba4e5f75_0'),
    (20371, 'https://wordwallscreens.azureedge.net/400/7505e04d38ac4f85867ab39940526a2e_0'),
    (20372, 'https://wordwallscreens.azureedge.net/400/9c33041efd8c4101835e8b8e20bf0c30_0'),
    (20373, 'https://wordwallscreens.azureedge.net/400/72a5934f2fd7478787d3235bcb7e09a5_0'),
    (20374, 'https://wordwallscreens.azureedge.net/400/2cd4bbe8d56b4fa0a0d6446b421564f8_0'),
    (20375, 'https://wordwallscreens.azureedge.net/400/348a0f757168460bb1a04e5a1adbcafd_58'),
    (20376, 'https://wordwallscreens.azureedge.net/400/f6de64be62584b28a872eed22af2f36c_0'),
    (20377, 'https://wordwallscreens.azureedge.net/400/f2052e66e8914cd1b115ba85c8ca90cb_49'),
    (20378, 'https://wordwallscreens.azureedge.net/400/9877b26ff79a4a8491f0a78417887447_0'),
    (20379, 'https://wordwallscreens.azureedge.net/400/0006f4ff14c540089f5c791e5c023b9b_0'),
    (20380, 'https://wordwallscreens.azureedge.net/400/2b0a857bda064147afdb4233f1190e7b_0'),
    (20381, 'https://wordwallscreens.azureedge.net/400/f656872dd1fb4c31ab94e75d48439cd7_0'),
    (20382, 'https://wordwallscreens.azureedge.net/400/f656872dd1fb4c31ab94e75d48439cd7_0'),
    (20383, 'https://wordwallscreens.azureedge.net/400/94b06c16e715412e8eb95255d53103eb_0'),
    (20384, 'https://wordwallscreens.azureedge.net/400/8a57fde1ddba4a69a009a81ab4d360b0_0'),
    (20385, 'https://wordwallscreens.azureedge.net/400/3c2157e066144c8291f7543af21a491b_0'),
    (20386, 'https://wordwallscreens.azureedge.net/400/8944ad31ef33408d83ad681d8db22c20_46'),
    (20387, 'https://wordwallscreens.azureedge.net/400/f1c94a7e5b0346c4bdf1bd4b03440bd7_0'),
    (20388, 'https://wordwallscreens.azureedge.net/400/7460b754c55448869310ff71c81f2cdd_0'),
    (20389, 'https://wordwallscreens.azureedge.net/400/658e838c848c4d66b1f65206da9a63b0_0'),
    (20390, 'https://wordwallscreens.azureedge.net/400/738888aa3daa4a4995dc84d3b4357d3a_0'),
    (20391, 'https://wordwallscreens.azureedge.net/400/e082bca9b7a146fa8b58f34287bc81eb_0'),
    (20392, 'https://wordwallscreens.azureedge.net/400/2497d3aba11a403daa2a9693b43dd8bf_0'),
    (20393, 'https://wordwallscreens.azureedge.net/400/0baeae4e95bd4a22aadad8c71821d14d_0'),
    (20394, 'https://wordwallscreens.azureedge.net/400/444e567d54374046a9bb65123d9e9d70_23b'),
    (20395, 'https://wordwallscreens.azureedge.net/400/a40dce1bc3b8446293030a9594318a99_26b'),
    (20396, 'https://wordwallscreens.azureedge.net/400/b9ebb91fe95642cda171bb8626dc3529_0'),
    (20397, 'https://wordwallscreens.azureedge.net/400/2b0a857bda064147afdb4233f1190e7b_0'),
    (20407, 'https://wordwallapp.azureedge.net/static/content/icons/themes/space.1b38zv-c3_cay-x-osw5vvg2.png');

\echo '=== Жаңарту алдында: суреті бар карточкалар ==='
SELECT COUNT(*) AS sureti_bar FROM cards
WHERE img1_url IS NOT NULL AND btrim(img1_url) <> '' AND img1_url <> 'None';

UPDATE cards c
SET img1_url = n.img_url
FROM nobay_16 n
WHERE c.id = n.card_id
  AND (c.img1_url IS NULL OR btrim(c.img1_url) = '' OR c.img1_url = 'None');

\echo '=== Жаңартудан кейін ==='
SELECT COUNT(*) AS sureti_bar FROM cards
WHERE img1_url IS NOT NULL AND btrim(img1_url) <> '' AND img1_url <> 'None';

\echo '=== Үлгі ==='
SELECT c.id, LEFT(c.name, 38) AS atauy, LEFT(c.img1_url, 58) AS nobai
FROM cards c JOIN nobay_16 n ON n.card_id = c.id
ORDER BY c.id LIMIT 6;

COMMIT;
