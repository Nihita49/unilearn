from openai import AsyncOpenAI

from .config import Settings


class SpeechToTextService:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.client = (
            AsyncOpenAI(api_key=settings.openai_api_key)
            if settings.openai_api_key
            else None
        )

    async def transcribe_audio(
        self,
        audio_bytes: bytes,
        filename: str,
        content_type: str | None = None,
        language: str = "en",
    ) -> str:
        if not audio_bytes:
            raise ValueError("Audio payload is empty.")

        if not self.client:
            raise RuntimeError(
                "Speech-to-text is not configured. Set OPENAI_API_KEY in the .env file."
            )

        audio_file = (filename, audio_bytes, content_type or "application/octet-stream")
        response = await self.client.audio.transcriptions.create(
            model=self.settings.openai_stt_model,
            file=audio_file,
            language=language,
        )
        transcript = (getattr(response, "text", "") or "").strip()
        if not transcript:
            raise RuntimeError("No transcript was generated from the uploaded audio.")
        return transcript
