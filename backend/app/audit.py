from datetime import datetime, timezone
import logging
from pathlib import Path

logger = logging.getLogger("tomato.audit")

_LOG_DIR = Path(__file__).resolve().parents[1] / "logs"
_AUDIT_LOG_FILE = _LOG_DIR / "audit.log"


def record_audit_event(
    event: str,
    actor: str = "",
    context: str = "",
    user_agent: str = "",
) -> None:
    """Append an operational audit record to the application log file."""
    timestamp = datetime.now(timezone.utc).isoformat()
    line = f"[{timestamp}] event={event} actor={actor} context={context} ua={user_agent}"
    logger.info(line)
    try:
        _LOG_DIR.mkdir(parents=True, exist_ok=True)
        with _AUDIT_LOG_FILE.open("a", encoding="utf-8") as fh:
            fh.write(line + "\n")
    except OSError:
        pass
