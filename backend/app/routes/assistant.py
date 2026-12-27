"""NL parser and bilingual AI assistant endpoints."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core.security import get_optional_user
from app.services.chat import respond_chat
from app.services.parser import parse_query

router = APIRouter(prefix="/api", tags=["assistant"])


class ParseRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=300)


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=500)
    context_query: dict[str, Any] | None = None


@router.post("/parse")
def parse_natural_language(payload: ParseRequest) -> dict:
    return parse_query(payload.query)


@router.post("/assistant/chat")
def assistant_chat(
    payload: ChatRequest,
    user: dict[str, Any] | None = Depends(get_optional_user),
) -> dict:
    return respond_chat(
        message=payload.message,
        user=user,
        context_query=payload.context_query,
    )
