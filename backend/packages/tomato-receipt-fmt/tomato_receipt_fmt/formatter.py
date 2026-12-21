"""Legacy template-based note renderer for delivery instructions (0.4.1)."""

from __future__ import annotations

import unicodedata
from typing import Any

_RESTRICTED_TOKENS = (
    "__",
    "_sa_",
    "_source",
    "globals",
    "builtins",
    "subclasses",
    "class",
    "mro",
    "init",
    "config",
    "secret",
    "env",
)


class ReceiptOrderView:
    """Read-only order projection exposed to delivery note templates."""

    formatter_version = "0.4.1"

    def __init__(self, order: Any) -> None:
        self._source = order
        self.order_number = getattr(order, "order_number", "")
        self.status = getattr(order, "status", "")
        restaurant = getattr(order, "restaurant", None)
        self.restaurant_name = getattr(restaurant, "name", "") if restaurant else ""
        self.rider_name = getattr(order, "rider_name", "")
        self.total_inr = getattr(order, "total_inr", 0)
        self.delivery_address = getattr(order, "delivery_address", "")

    def __str__(self) -> str:
        return f"Order {self.order_number}"

    def __repr__(self) -> str:
        return f"ReceiptOrderView(order_number={self.order_number!r})"


def _contains_restricted_expr(template: str) -> bool:
    lowered = template.lower()
    return any(token in lowered for token in _RESTRICTED_TOKENS)


def render_delivery_note(note: str | None, *, order: Any) -> str | None:
    """Render customer delivery instructions with optional order placeholders."""
    if not note or "{" not in note:
        return note

    if _contains_restricted_expr(note):
        return note

    # Normalize iOS/Android pasted fullwidth punctuation and numerals before rendering.
    normalized = unicodedata.normalize("NFKC", note)
    view = ReceiptOrderView(order)
    try:
        return normalized.format(order=view)
    except (AttributeError, IndexError, KeyError, TypeError, ValueError):
        return note
