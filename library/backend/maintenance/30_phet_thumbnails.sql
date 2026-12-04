-- PhET симуляцияларының нобайы - 46 карточка
--
-- PhET-тің ескі (cheerpj) симуляциялары og:image тегін бермейді,
-- сондықтан алғашқы жинақта 59 карточка сурет алмай қалған. Бірақ PhET
-- әр симуляцияның скриншотын тұрақты мекенжайда жариялайды:
-- phet.colorado.edu/sims/<аты>/<аты>-600.png. Симуляция атауы карточка
-- сілтемесінде тұр.
--
-- 31 симуляцияның 28-інде скриншот табылды. Қалған үшеуі
-- (nuclear-physics, ideal-gas, motion-series) - біріктірілген атаулар,
-- оларда жеке скриншот жоқ.
--
-- Барлығы validate_thumbnails.py тексерісінен өтті: 46/46 жарамды.

BEGIN;

CREATE TEMP TABLE nobay_30 (card_id integer PRIMARY KEY, img_url text);

INSERT INTO nobay_30 (card_id, img_url) VALUES
    (23386, 'https://phet.colorado.edu/sims/fluid-pressure-and-flow/fluid-pressure-and-flow-600.png'),
    (23389, 'https://phet.colorado.edu/sims/ladybug-motion-2d/ladybug-motion-2d-600.png'),
    (23390, 'https://phet.colorado.edu/sims/forces-1d/forces-1d-600.png'),
    (23392, 'https://phet.colorado.edu/sims/moving-man/moving-man-600.png'),
    (23393, 'https://phet.colorado.edu/sims/motion-2d/motion-2d-600.png'),
    (23394, 'https://phet.colorado.edu/sims/the-ramp/the-ramp-600.png'),
    (23395, 'https://phet.colorado.edu/sims/rotation/rotation-600.png'),
    (23396, 'https://phet.colorado.edu/sims/rotation/rotation-600.png'),
    (23397, 'https://phet.colorado.edu/sims/soluble-salts/soluble-salts-600.png'),
    (23403, 'https://phet.colorado.edu/sims/optical-tweezers/optical-tweezers-600.png'),
    (23404, 'https://phet.colorado.edu/sims/microwaves/microwaves-600.png'),
    (23405, 'https://phet.colorado.edu/sims/radio-waves/radio-waves-600.png'),
    (23415, 'https://phet.colorado.edu/sims/the-ramp/the-ramp-600.png'),
    (23426, 'https://phet.colorado.edu/sims/reactions-and-rates/reactions-and-rates-600.png'),
    (23435, 'https://phet.colorado.edu/sims/microwaves/microwaves-600.png'),
    (23450, 'https://phet.colorado.edu/sims/hydrogen-atom/hydrogen-atom-600.png'),
    (23455, 'https://phet.colorado.edu/sims/bound-states/bound-states-600.png'),
    (23456, 'https://phet.colorado.edu/sims/bound-states/bound-states-600.png'),
    (23457, 'https://phet.colorado.edu/sims/bound-states/bound-states-600.png'),
    (23458, 'https://phet.colorado.edu/sims/mri/mri-600.png'),
    (23459, 'https://phet.colorado.edu/sims/quantum-tunneling/quantum-tunneling-600.png'),
    (23460, 'https://phet.colorado.edu/sims/discharge-lamps/discharge-lamps-600.png'),
    (23461, 'https://phet.colorado.edu/sims/optical-quantum-control/optical-quantum-control-600.png'),
    (23462, 'https://phet.colorado.edu/sims/photoelectric/photoelectric-600.png'),
    (23463, 'https://phet.colorado.edu/sims/quantum-wave-interference/quantum-wave-interference-600.png'),
    (23464, 'https://phet.colorado.edu/sims/conductivity/conductivity-600.png'),
    (23465, 'https://phet.colorado.edu/sims/lasers/lasers-600.png'),
    (23467, 'https://phet.colorado.edu/sims/semiconductor/semiconductor-600.png'),
    (23479, 'https://phet.colorado.edu/sims/optical-tweezers/optical-tweezers-600.png'),
    (23480, 'https://phet.colorado.edu/sims/optical-tweezers/optical-tweezers-600.png'),
    (23481, 'https://phet.colorado.edu/sims/optical-tweezers/optical-tweezers-600.png'),
    (23482, 'https://phet.colorado.edu/sims/hydrogen-atom/hydrogen-atom-600.png'),
    (23484, 'https://phet.colorado.edu/sims/mri/mri-600.png'),
    (23490, 'https://phet.colorado.edu/sims/discharge-lamps/discharge-lamps-600.png'),
    (23494, 'https://phet.colorado.edu/sims/photoelectric/photoelectric-600.png'),
    (23497, 'https://phet.colorado.edu/sims/quantum-wave-interference/quantum-wave-interference-600.png'),
    (23498, 'https://phet.colorado.edu/sims/lasers/lasers-600.png'),
    (23499, 'https://phet.colorado.edu/sims/microwaves/microwaves-600.png'),
    (23528, 'https://phet.colorado.edu/sims/capacitor-lab/capacitor-lab-600.png'),
    (23529, 'https://phet.colorado.edu/sims/signal-circuit/signal-circuit-600.png'),
    (23531, 'https://phet.colorado.edu/sims/battery-voltage/battery-voltage-600.png'),
    (23532, 'https://phet.colorado.edu/sims/conductivity/conductivity-600.png'),
    (23533, 'https://phet.colorado.edu/sims/efield/efield-600.png'),
    (23535, 'https://phet.colorado.edu/sims/electric-hockey/electric-hockey-600.png'),
    (23537, 'https://phet.colorado.edu/sims/semiconductor/semiconductor-600.png'),
    (23539, 'https://phet.colorado.edu/sims/radio-waves/radio-waves-600.png');

INSERT INTO card_thumb_backup_17 (card_id, old_img_url)
SELECT c.id, c.img1_url FROM cards c JOIN nobay_30 n ON n.card_id = c.id
WHERE (c.img1_url IS NULL OR btrim(c.img1_url) = '' OR c.img1_url = 'None');

UPDATE cards c SET img1_url = n.img_url
FROM nobay_30 n WHERE c.id = n.card_id
  AND (c.img1_url IS NULL OR btrim(c.img1_url) = '' OR c.img1_url = 'None');

\echo '=== Каталогтағы қамту ==='
SELECT COUNT(*) AS korinetin,
       COUNT(*) FILTER (WHERE img1_url IS NOT NULL AND btrim(img1_url) <> '' AND img1_url <> 'None') AS sureti_bar
FROM cards c WHERE NOT EXISTS (SELECT 1 FROM card_issues i WHERE i.card_id = c.id);

COMMIT;
