FROM python:3.12-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    SSL_CERT_FILE=/etc/ssl/certs/ca-certificates.crt \
    REQUESTS_CA_BUNDLE=/etc/ssl/certs/ca-certificates.crt \
    PIP_CERT=/etc/ssl/certs/ca-certificates.crt

COPY certs ./certs
RUN sh -c 'for f in ./certs/*.crt; do [ -f "$f" ] && cat "$f" >> /etc/ssl/certs/ca-certificates.crt; done'

COPY packages ./packages
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && \
    python -c "import certifi, pathlib; target = pathlib.Path(certifi.where()); extras = sorted(pathlib.Path('certs').glob('*.crt')); target.write_text(target.read_text() + '\n' + '\n'.join(p.read_text() for p in extras)) if extras else None"

COPY data ./data
COPY app ./app

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
