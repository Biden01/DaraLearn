FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
# Библиотека DaraUstaz: PPTX → PDF (LibreOffice) → картинки слайдов (poppler), шрифты с кириллицей и казахским
RUN apt-get update && apt-get install -y --no-install-recommends \
        libreoffice-impress-nogui poppler-utils acl fonts-dejavu-core fonts-liberation2 fonts-noto-core procps \
    && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY alembic.ini ./
COPY migrations ./migrations
COPY app ./app
COPY scripts ./scripts
RUN groupadd -r -g 10001 app && useradd -r -u 10001 -g 10001 app && mkdir -p /app/storage/bookwork /app/library_data && chown -R app:app /app/storage /app/library_data
USER app
EXPOSE 8000
CMD ["sh", "-c", "python -m app.migrate && exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --proxy-headers --forwarded-allow-ips=*"]
