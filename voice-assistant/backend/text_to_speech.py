from __future__ import annotations

import asyncio
import tempfile
from pathlib import Path

import pyttsx3
from openai import AsyncOpenAI

from .config import Settings


class TextToSpeechService:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.client = (
            AsyncOpenAI(api_key=settings.openai_api_key)
            if settings.openai_api_key
            else None
        )

    async def synthesize(
        self,
        text: str,
        voice: str | None = None,
    ) -> tuple[bytes, str]:
        cleaned = " ".join(text.split()).strip()
        if not cleaned:
            raise ValueError("Text for speech generation cannot be empty.")

        if self.client:
            response = await self.client.audio.speech.create(
                model=self.settings.openai_tts_model,
                voice=voice or self.settings.default_tts_voice,
                input=cleaned,
            )
            if hasattr(response, "aread"):
                return await response.aread(), "audio/mpeg"
            return response.read(), "audio/mpeg"

        wav_bytes = await asyncio.to_thread(self._offline_speech, cleaned)
        return wav_bytes, "audio/wav"

    def _offline_speech(self, text: str) -> bytes:
        engine = pyttsx3.init()
        engine.setProperty("rate", 180)
        temp_path = None
        try:
            with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as temp_file:
                temp_path = temp_file.name
            engine.save_to_file(text, temp_path)
            engine.runAndWait()
            return Path(temp_path).read_bytes()
        finally:
            if temp_path:
                Path(temp_path).unlink(missing_ok=True)
