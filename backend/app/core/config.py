from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "Student Success OS"
    environment: str = "development"
    database_url: str = "postgresql+psycopg://daralearn:daralearn@localhost:5432/daralearn"
    cors_origins: list[str] = ["http://localhost:5173"]
    llm_api_key: str = ""
    # нет надёжного дефолта — модели OpenAI меняются быстро, задавать явно в .env
    llm_model: str = ""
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
    # Файлы библиотеки DaraUstaz: внутри media/ и uploads/ (пути в базе — «uploads/documents/…», «media/…»)
    library_data_dir: str = "./library_data"
    bookwork_max_photo_mb: int = 8
    # модель OpenAI с поддержкой vision; пусто — берём llm_model
    vision_model: str = ""

    @property
    def is_production(self) -> bool:
        return self.environment.lower() == "production"


settings = Settings()
