# Библиотека DaraUstaz (бывший Ustaz)

Часть проекта DaraLearn: материалы, КСП, тесты, ИИ-инструменты, презентации с показом на уроке, оплата Kaspi.
Сайт — https://ustaz.daralearn.kz (кабинет платформы там же, на `/app/`).

- `backend/` — FastAPI (async). Таблицы — схема `library` общей базы `daralearn`, подключение под ролью
  `library_svc` (search_path = library, public). Пользователи — общая `public.users`, вход — cookie `dl_session`
  от `/api/auth/login` платформы. Миграции — свой alembic (version table в схеме library).
- `frontend/` — React + TypeScript + Vite. Язык общий с кабинетом (`dl_lang`), переводы — `src/shared/i18n/{ru,kk}.ts`.

Запуск и выкладка — общие для всего проекта: сервисы `library` и `library-web` в `docker-compose.yml`,
сборка и миграции — в `deploy/deploy.sh`, проверки — в `.github/workflows/ci.yml`.
Секреты библиотеки — `library.env` в корне (вне git), файлы материалов — `library/data/{media,uploads}` (вне git).

История коммитов бывших репозиториев UstazOn-backend и ustazon-frontend сохранена (git subtree).
Дальше модули библиотеки постепенно переносятся в `backend/app/modules/` и `frontend/src/app/`.
