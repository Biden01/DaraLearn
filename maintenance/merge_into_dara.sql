-- DaraUstaz: перенос библиотеки Ustaz в общую базу платформы (схема library).
-- Запускается из merge_into_dara.sh после того, как:
--   1) таблицы Ustaz восстановлены в схему library базы daralearn;
--   2) пользователи Ustaz перенесены в public.users (scripts/import_ustaz_users.py, связь по ustaz_id).
-- Весь файл — одна транзакция (psql --single-transaction -v ON_ERROR_STOP=1): любая ошибка = откат.
-- Переменная: :'svc_password' — пароль роли library_svc.

-- 0. Все владельцы данных библиотеки должны быть в public.users
DO $$
DECLARE missing int;
BEGIN
  SELECT count(*) INTO missing FROM library.users l
   WHERE NOT EXISTS (SELECT 1 FROM public.users u WHERE u.ustaz_id = l.id);
  IF missing > 0 THEN
    RAISE EXCEPTION 'В public.users нет % пользователей Ustaz: сначала import_ustaz_users', missing;
  END IF;
END $$;

-- 1. Перепривязка всех ссылок на пользователей: старый id Ustaz -> id платформы.
--    Сначала id делаем отрицательными, потом сопоставляем: так не бывает временных
--    дублей в составных ключах (card_favorites (user_id, card_id)).
CREATE TEMP TABLE fk_map (tbl text, col text, con text, ondelete text, not_null bool) ON COMMIT DROP;
INSERT INTO fk_map
SELECT c.conrelid::regclass::text, a.attname, c.conname,
       CASE c.confdeltype WHEN 'c' THEN 'CASCADE' WHEN 'n' THEN 'SET NULL' WHEN 'r' THEN 'RESTRICT' ELSE 'NO ACTION' END,
       a.attnotnull
  FROM pg_constraint c
  JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
 WHERE c.contype = 'f' AND c.confrelid = 'library.users'::regclass;

DO $$
DECLARE r record; orphans int; total int := 0;
BEGIN
  FOR r IN SELECT * FROM fk_map LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.tbl, r.con);
    EXECUTE format('UPDATE %s SET %I = -%I WHERE %I IS NOT NULL', r.tbl, r.col, r.col, r.col);
    EXECUTE format('UPDATE %1$s x SET %2$I = u.id FROM public.users u WHERE u.ustaz_id = -x.%2$I AND x.%2$I < 0',
                   r.tbl, r.col);
    EXECUTE format('SELECT count(*) FROM %s WHERE %I < 0', r.tbl, r.col) INTO orphans;
    IF orphans > 0 THEN
      IF r.not_null THEN
        RAISE EXCEPTION '%.%: % строк ссылаются на неперенесённых пользователей', r.tbl, r.col, orphans;
      END IF;
      EXECUTE format('UPDATE %s SET %I = NULL WHERE %I < 0', r.tbl, r.col, r.col);
      RAISE NOTICE '%.%: % ссылок обнулено', r.tbl, r.col, orphans;
    END IF;
    EXECUTE format('ALTER TABLE %s ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES public.users(id) ON DELETE %s',
                   r.tbl, r.con, r.col, r.ondelete);
    total := total + 1;
  END LOOP;
  RAISE NOTICE 'Перепривязано внешних ключей: %', total;
END $$;

-- 2. Старая таблица пользователей Ustaz больше не нужна сервису (удалить через 30 дней)
ALTER TABLE library.users RENAME TO _users_legacy;

-- 3. Роль сервиса библиотеки: владеет схемой library, в public видит только users
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'library_svc') THEN
    CREATE ROLE library_svc LOGIN;
  END IF;
END $$;
ALTER ROLE library_svc WITH LOGIN PASSWORD :'svc_password';
ALTER ROLE library_svc SET search_path = library, public;

ALTER SCHEMA library OWNER TO library_svc;
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT c.oid::regclass AS obj, c.relkind FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'library' AND c.relkind IN ('r', 'p', 'v', 'm')
  LOOP
    EXECUTE format('ALTER TABLE %s OWNER TO library_svc', r.obj);  -- вместе с OWNED BY-последовательностями
  END LOOP;
  FOR r IN SELECT c.oid::regclass AS obj FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'library' AND c.relkind = 'S'
             -- последовательности serial-колонок уже сменили владельца вместе с таблицей
             AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.deptype IN ('a', 'i'))
  LOOP
    EXECUTE format('ALTER SEQUENCE %s OWNER TO library_svc', r.obj);
  END LOOP;
END $$;

GRANT USAGE ON SCHEMA public TO library_svc;
GRANT SELECT ON public.users TO library_svc;
GRANT REFERENCES (id) ON public.users TO library_svc;
GRANT UPDATE (password_hash, name, phone, terms_accepted_at, terms_version, terms_accepted_ip, library_admin)
   ON public.users TO library_svc;
