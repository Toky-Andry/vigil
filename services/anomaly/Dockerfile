FROM python:3.12-slim
WORKDIR /app

COPY requirements*.txt ./
RUN pip install --no-cache-dir -r requirements.txt

RUN useradd --create-home --uid 10001 app
COPY --chown=app:app . .

ENV PYTHONUNBUFFERED=1
USER app
CMD ["python", "anomaly_service.py"]
