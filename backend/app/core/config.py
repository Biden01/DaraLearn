from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "Student Success OS"
    environment: str = "development"
    database_url: str = "postgresql+psycopg://daralearn:daralearn@localhost:5432/daralearn"
    cors_origins: list[str] = ["http://localhost:5173"]
    # Основная модель (сложные задачи: ҚМЖ, тесты, презентации, тьютор). Любой OpenAI-совместимый API:
    # OpenAI — base_url пустой; Claude — LLM_BASE_URL=https://api.anthropic.com/v1/ и его ключ/модель.
    llm_api_key: str = ""
    # нет надёжного дефолта — модели меняются быстро, задавать явно в .env
    llm_model: str = ""
    llm_base_url: str = ""
    # Быстрая модель для простых задач (DeepSeek): ИИ-чат, слайд, ДЗ, рубрика, тест. Она же — запасная,
    # если основной нет или он не ответил (например, кончились деньги на счёте).
    deepseek_api_key: str = ""
    deepseek_model: str = "deepseek-chat"
    deepseek_base_url: str = "https://api.deepseek.com"
    # Scrum: галочку «сделано» сервер проверяет по коммитам main с тегом [dev-<id>] и их CI
    dev_github_repo: str = "Biden01/DaraLearn"
    dev_github_token: str = ""  # необязателен: без него лимит GitHub API 60 запросов в час
    # тест — тоже DeepSeek: 30 вопросов на казахском у Claude не укладываются в 60 с (таймаут nginx)
    llm_fast_features: set[str] = {"chat", "slide_rewrite", "homework", "rubric", "test", "sor", "soch", "worksheet",
                                    "class_hour", "open_lesson", "ktp", "adapt"}
    tutor_daily_limit: int = 60       # сообщений AI Tutor на ученика в сутки
    check_delay_hours: int = 48       # через сколько после помощи — отложенная проверка

    # Подпись сессионных JWT (обязательно задать в .env на проде)
    jwt_secret: str = "dev-secret-change-me"
    session_days: int = 30
    terms_version: str = "2026-12-04"  # редакция соглашения/оферты DaraUstaz, которую принимает учитель

    # Токен для просмотра заявок с лендинга (GET /api/leads)
    admin_token: str = ""
    # email'ы, которые при регистрации сразу получают роль администратора
    admin_emails: list[str] = []

    # «Показать решение» (PLAN.md §9 #6): выключено по умолчанию — готово, но не включено в пилот.
    bookwork_check_enabled: bool = False
    bookwork_storage_dir: str = "./storage/bookwork"
    # Immutable, authenticated learning assets; keep this volume outside frontend builds.
    content_storage_dir: str = "./storage/content"
    # Файлы библиотеки DaraUstaz: внутри media/ и uploads/ (пути в базе — «uploads/documents/…», «media/…»)
    library_data_dir: str = "./library_data"
    bookwork_max_photo_mb: int = 8

    # Тариф DaraUstaz (как у Higgsfield): бесплатно — каталог, N открытий в месяц и стартовые кредиты ИИ;
    # подписка — без лимита открытий и кредиты каждый месяц (не переносятся); сверху — пакеты кредитов.
    # Пока library_paywall=false, ничего не ограничивается и кредиты не списываются (цифры не утверждены).
    library_paywall: bool = False
    library_price_month: int = 2990          # тенге за месяц подписки
    library_free_views: int = 10             # открытий материалов/ҚМЖ в месяц без подписки
    library_welcome_credits: int = 30        # один раз, при первом обращении
    library_month_credits: int = 300         # каждый календарный месяц активной подписки
    # пакеты кредитов: код → (кредитов, цена в тенге); покупают только подписчики
    library_credit_packs: dict[str, tuple[int, int]] = {
        "credits_100": (100, 990), "credits_300": (300, 2490), "credits_1000": (1000, 6990)}
    # цена действий ИИ в кредитах
    library_ai_costs: dict[str, int] = {
        "chat": 1, "slide_rewrite": 1, "homework": 3, "rubric": 3, "test": 5, "lesson_plan": 5,
        "presentation": 15, "class_assist": 5, "sor": 5, "soch": 5, "worksheet": 3, "class_hour": 3,
        "open_lesson": 5, "ktp": 5, "adapt": 2}
    # бонус автору опубликованного ИИ-материала: кредитов за каждого нового учителя, открывшего материал
    # (один раз на учителя), и потолок бонусов автору в месяц; 0 — бонусы выключены
    library_author_bonus: int = 1
    library_author_bonus_month_cap: int = 100
    whatsapp_phone: str = ""     # WhatsApp менеджера колл-центра (только цифры, 77XXXXXXXXX): подписка и кредиты — через него
    # модель OpenAI с поддержкой vision; пусто — берём llm_model
    vision_model: str = ""

    @property
    def is_production(self) -> bool:
        return self.environment.lower() == "production"


settings = Settings()
