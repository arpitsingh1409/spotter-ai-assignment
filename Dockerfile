FROM node:22-slim AS frontend
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.14-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 DJANGO_DEBUG=0
WORKDIR /app
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ ./
COPY --from=frontend /web/dist ./static_build
RUN python -m whitenoise.compress static_build
RUN useradd --system --no-create-home app
USER app
# One worker: plans live in this process's memory.
CMD exec gunicorn config.wsgi --workers 1 --threads 8 --timeout 60 --bind :${PORT:-8080}
