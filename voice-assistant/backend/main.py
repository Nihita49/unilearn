from __future__ import annotations

from uuid import uuid4

import uvicorn
from fastapi import FastAPI, File, Form, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, Field

from .assistant import AccessibleAssistant
from .config import get_settings
from .speech_to_text import SpeechToTextService
from .text_to_speech import TextToSpeechService

settings = get_settings()
assistant_service = AccessibleAssistant(settings)
stt_service = SpeechToTextService(settings)
tts_service = TextToSpeechService(settings)

app = FastAPI(title=settings.app_name, debug=settings.debug)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ChatRequest(BaseModel):
    session_id: str | None = None
    message: str = Field(min_length=1, max_length=4000)
    visual_impairment: bool = False


class TextToSpeechRequest(BaseModel):
    text: str = Field(min_length=1, max_length=4000)
    voice: str | None = None


@app.get("/health")
async def health() -> dict[str, object]:
    return {
        "status": "ok",
        "app": settings.app_name,
        "chat_model": settings.openai_chat_model,
        "stt_enabled": bool(settings.openai_api_key),
        "tts_provider": "openai" if settings.openai_api_key else "pyttsx3",
    }


@app.post("/api/chat")
async def chat(payload: ChatRequest) -> dict[str, object]:
    session_id = payload.session_id or str(uuid4())
    return await assistant_service.reply(
        session_id=session_id,
        message=payload.message,
        visual_impairment=payload.visual_impairment,
    )


@app.websocket("/ws/chat")
async def websocket_chat(websocket: WebSocket) -> None:
    await websocket.accept()
    try:
        while True:
            payload = await websocket.receive_json()
            message = str(payload.get("message", "")).strip()
            if not message:
                await websocket.send_json(
                    {"type": "error", "message": "A message is required."}
                )
                continue

            session_id = str(payload.get("session_id") or uuid4())
            visual_impairment = bool(payload.get("visual_impairment", False))

            await websocket.send_json({"type": "session", "session_id": session_id})
            async for event in assistant_service.stream_reply(
                session_id=session_id,
                message=message,
                visual_impairment=visual_impairment,
            ):
                await websocket.send_json(event)
    except WebSocketDisconnect:
        return
    except Exception as exc:  # pragma: no cover
        await websocket.send_json({"type": "error", "message": str(exc)})


@app.post("/api/speech-to-text")
async def speech_to_text(
    file: UploadFile = File(...),
    language: str = Form(default="en"),
) -> dict[str, str]:
    try:
        audio_bytes = await file.read()
        transcript = await stt_service.transcribe_audio(
            audio_bytes=audio_bytes,
            filename=file.filename or "recording.webm",
            content_type=file.content_type,
            language=language,
        )
        return {"transcript": transcript}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.post("/api/text-to-speech")
async def text_to_speech(payload: TextToSpeechRequest) -> Response:
    try:
        audio_bytes, media_type = await tts_service.synthesize(
            text=payload.text,
            voice=payload.voice,
        )
        return Response(content=audio_bytes, media_type=media_type)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.delete("/api/chat/{session_id}")
async def reset_chat(session_id: str) -> dict[str, str]:
    assistant_service.reset(session_id)
    return {"status": "reset", "session_id": session_id}


if __name__ == "__main__":
    uvicorn.run(
        "backend.main:app",
        host=settings.host,
        port=settings.port,
        reload=settings.debug,
    )
