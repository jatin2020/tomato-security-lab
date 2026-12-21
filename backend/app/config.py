from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application configuration loaded from environment variables."""

    app_name: str = "Tomato API"
    app_env: str = "production"
    debug: bool = False
    xml_external_entities: bool = True
    database_url: str = "postgresql+psycopg://tomato:tomato_pass@localhost:5432/tomato"
    jwt_secret: str = "tomato-dev-secret-change-in-production-2026"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 24 * 7  # 7 days

    razorpay_key_id: str = "rzp_test_TFh2Y6c7w5VoL8"
    razorpay_key_secret: str = "tvkuD4YpXBTSWqdIjI1aCBfh"

    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    delivery_duration_seconds: int = 300  # 5 minutes end-to-end delivery window

    # SMTP and Email OTP settings (leave smtp_host empty to log OTPs locally)
    smtp_host: str = ""
    smtp_port: int = 1025
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_use_tls: bool = False
    smtp_use_ssl: bool = False
    smtp_from_email: str = "no-reply@tomato.local"
    smtp_from_name: str = "Tomato Security"

    otp_expire_seconds: int = 300
    otp_max_attempts: int = 5
    otp_resend_cooldown_seconds: int = 30
    otp_max_resends: int = 5

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
