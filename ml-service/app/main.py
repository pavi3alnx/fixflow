import logging
import os
import secrets
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.inference import Predictor
from app.text import normalize

log = logging.getLogger("fixflow.ml")
DEFAULT_MODEL = Path(__file__).resolve().parents[1] / "artifacts" / "category.joblib"


class PredictionInput(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    description: str = Field(min_length=10, max_length=10000, repr=False)

    @field_validator("description")
    @classmethod
    def valid_text(cls, value):
        if len(normalize(value)) < 10:
            raise ValueError("Provide at least 10 nonblank characters")
        return normalize(value)


class PredictionOutput(BaseModel):
    categoryCode: str
    confidence: float = Field(ge=0, le=1)
    modelVersion: str


def create_app(model_path: Path | None = None, token: str | None = None):
    configured_token = token if token is not None else os.getenv("ML_SERVICE_TOKEN", "")

    @asynccontextmanager
    async def lifespan(app):
        app.state.predictor = None
        if len(configured_token) >= 32:
            try:
                app.state.predictor = Predictor(model_path or Path(os.getenv("ML_MODEL_PATH", str(DEFAULT_MODEL))))
            except Exception:
                log.error("ML model unavailable; readiness disabled")
        else:
            log.error("ML service authentication is not configured; readiness disabled")
        yield
        app.state.predictor = None

    app = FastAPI(title="FixFlow internal category inference", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)

    @app.middleware("http")
    async def body_limit(request, call_next):
        # Bound chunked bodies too; do not trust Content-Length alone.
        size = 0
        chunks = []
        async for chunk in request.stream():
            size += len(chunk)
            if size > 65536:
                return JSONResponse(status_code=413, content={"detail": "Request too large"})
            chunks.append(chunk)
        request._body = b"".join(chunks)
        return await call_next(request)

    @app.exception_handler(RequestValidationError)
    async def invalid(request, exception):
        # FastAPI's default includes rejected raw input. Keep descriptions out of errors.
        return JSONResponse(status_code=422, content={"detail": "Invalid prediction input"})

    def authorize(x_ml_token: str | None = Header(default=None)):
        if len(configured_token) < 32 or not secrets.compare_digest(x_ml_token or "", configured_token):
            raise HTTPException(401, "Inference authentication required")

    @app.get("/health")
    def health():
        return {"status": "alive"}

    @app.get("/ready")
    def ready():
        if app.state.predictor is None:
            raise HTTPException(503, "Inference unavailable")
        return {"status": "ready"}

    @app.post("/predict", response_model=PredictionOutput, dependencies=[Depends(authorize)])
    def predict(body: PredictionInput):
        if app.state.predictor is None:
            raise HTTPException(503, "Inference unavailable")
        try:
            return app.state.predictor.predict(body.description)
        except Exception:
            log.error("ML inference failed")
            raise HTTPException(503, "Inference unavailable") from None

    return app


app = create_app()
