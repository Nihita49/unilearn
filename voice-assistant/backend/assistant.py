from __future__ import annotations

from collections import defaultdict, deque
from typing import AsyncIterator

from openai import AsyncOpenAI

from .config import Settings


class ConversationStore:
    def __init__(self, max_history: int = 12) -> None:
        self.max_history = max_history
        self._messages: dict[str, deque[dict[str, str]]] = defaultdict(
            lambda: deque(maxlen=self.max_history)
        )

    def get(self, session_id: str) -> list[dict[str, str]]:
        return list(self._messages[session_id])

    def add(self, session_id: str, role: str, content: str) -> None:
        self._messages[session_id].append({"role": role, "content": content})

    def reset(self, session_id: str) -> None:
        self._messages.pop(session_id, None)


class AccessibleAssistant:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.client = (
            AsyncOpenAI(api_key=settings.openai_api_key)
            if settings.openai_api_key
            else None
        )
        self.store = ConversationStore(max_history=settings.max_history_messages)

    def _system_prompt(self, visual_impairment: bool) -> str:
        prompt = (
            "You are a professional, real-time educational voice assistant. "
            "Your job is to be clear, accurate, calm, and helpful. "
            "Give direct answers first, then examples, then next steps when helpful. "
            "When you do not know something, say so briefly and suggest what to ask next. "
            "Prefer concise spoken language, but stay complete enough for real use. "
            "Avoid markdown tables. Use short paragraphs and numbered steps when useful."
        )
        if visual_impairment:
            prompt += (
                " The user may have visual impairment. Optimize every answer for audio delivery. "
                "Do not say 'as you can see' or refer to visual layout. "
                "Read important labels aloud, describe actions in sequence, and end with a clear next action."
            )
        return prompt

    def _suggestions(self, message: str) -> list[str]:
        lowered = message.lower()
        if any(word in lowered for word in ["study", "plan", "schedule"]):
            return [
                "Break this into a 20-minute study plan",
                "Quiz me on this topic",
                "Explain the hardest part simply",
            ]
        if any(word in lowered for word in ["explain", "what is", "how does"]):
            return [
                "Give me a real-world example",
                "Summarize this in 3 points",
                "Ask me one practice question",
            ]
        if any(word in lowered for word in ["quiz", "test", "practice"]):
            return [
                "Give me a harder question",
                "Explain why the answer is correct",
                "Turn this into flashcards",
            ]
        return [
            "Summarize this simply",
            "Give me an example",
            "What should I learn next?",
        ]

    def _fallback_reply(self, message: str, visual_impairment: bool) -> str:
        starter = (
            "I can help with explanations, summaries, study plans, practice questions, and voice-first guidance."
        )
        if any(word in message.lower() for word in ["photosynthesis", "ecosystem", "biology"]):
            body = (
                "Here is a strong quick explanation. Photosynthesis is the process plants use to turn sunlight, water, and carbon dioxide into food and oxygen. "
                "The key idea is energy conversion: light energy becomes stored chemical energy. "
                "A good next step is to compare photosynthesis with cellular respiration so you understand how energy moves through living systems."
            )
        else:
            body = (
                "Ask me the topic, your learning goal, and whether you want a summary, detailed explanation, practice quiz, or step-by-step lesson. "
                "I will respond in a tutoring style and can keep answers optimized for spoken delivery."
            )
        if visual_impairment:
            body += " For audio use, I will keep directions sequential and avoid visual references."
        return f"{starter} {body}"

    async def reply(
        self,
        session_id: str,
        message: str,
        visual_impairment: bool = False,
    ) -> dict[str, object]:
        history = self.store.get(session_id)
        if not self.client:
            reply_text = self._fallback_reply(message, visual_impairment)
        else:
            response = await self.client.chat.completions.create(
                model=self.settings.openai_chat_model,
                temperature=0.4,
                messages=[
                    {"role": "system", "content": self._system_prompt(visual_impairment)},
                    *history,
                    {"role": "user", "content": message},
                ],
            )
            reply_text = response.choices[0].message.content or self._fallback_reply(
                message, visual_impairment
            )

        self.store.add(session_id, "user", message)
        self.store.add(session_id, "assistant", reply_text)

        return {
            "session_id": session_id,
            "reply": reply_text,
            "suggestions": self._suggestions(message),
        }

    async def stream_reply(
        self,
        session_id: str,
        message: str,
        visual_impairment: bool = False,
    ) -> AsyncIterator[dict[str, object]]:
        self.store.add(session_id, "user", message)
        yield {"type": "status", "status": "thinking"}

        if not self.client:
            fallback = self._fallback_reply(message, visual_impairment)
            yield {"type": "delta", "text": fallback}
            self.store.add(session_id, "assistant", fallback)
            yield {
                "type": "done",
                "reply": fallback,
                "session_id": session_id,
                "suggestions": self._suggestions(message),
            }
            return

        stream = await self.client.chat.completions.create(
            model=self.settings.openai_chat_model,
            temperature=0.4,
            stream=True,
            messages=[
                {"role": "system", "content": self._system_prompt(visual_impairment)},
                *self.store.get(session_id)[:-1],
                {"role": "user", "content": message},
            ],
        )

        chunks: list[str] = []
        async for part in stream:
            delta = part.choices[0].delta.content or ""
            if delta:
                chunks.append(delta)
                yield {"type": "delta", "text": delta}

        full_reply = "".join(chunks).strip() or self._fallback_reply(
            message, visual_impairment
        )
        self.store.add(session_id, "assistant", full_reply)
        yield {
            "type": "done",
            "reply": full_reply,
            "session_id": session_id,
            "suggestions": self._suggestions(message),
        }

    def reset(self, session_id: str) -> None:
        self.store.reset(session_id)
