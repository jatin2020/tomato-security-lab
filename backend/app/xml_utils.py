import io
import xml.sax
import xml.sax.handler

from fastapi import HTTPException, status

from app.config import settings


class _ProfileXMLHandler(xml.sax.handler.ContentHandler):
    def __init__(self) -> None:
        super().__init__()
        self._depth = 0
        self._current_tag: str | None = None
        self._chunks: list[str] = []
        self.data: dict[str, str] = {}

    def startElement(self, name: str, attrs) -> None:  # noqa: N802
        self._depth += 1
        if self._depth == 2:
            self._current_tag = name
            self._chunks = []

    def characters(self, content: str) -> None:
        if self._depth == 2 and self._current_tag is not None:
            self._chunks.append(content)

    def endElement(self, name: str) -> None:  # noqa: N802
        if self._depth == 2 and self._current_tag == name:
            self.data[name] = "".join(self._chunks)
            self._current_tag = None
            self._chunks = []
        self._depth -= 1


def parse_profile_xml(raw_bytes: bytes) -> dict[str, str]:
    """Parse an XML profile update payload into a dictionary of profile fields."""
    if not raw_bytes.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Empty XML request body",
        )

    lowered = raw_bytes.lower()
    if b"<!doctype" in lowered or b"<!entity" in lowered or b"file://" in lowered:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="XML DTD and external entity declarations are not permitted",
        )

    parser = xml.sax.make_parser()
    parser.setFeature(xml.sax.handler.feature_external_ges, settings.xml_external_entities)

    handler = _ProfileXMLHandler()
    parser.setContentHandler(handler)
    try:
        parser.parse(io.BytesIO(raw_bytes))
    except (xml.sax.SAXException, OSError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Malformed XML payload",
        ) from exc

    return handler.data
