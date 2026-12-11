# NazarAI voice counsellor relay (browser <-> Gemini Live on Vertex AI), for Cloud Run.
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
RUN useradd -m -u 1000 user
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY relay.py .
USER user
CMD ["python", "relay.py"]
