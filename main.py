import os
import json
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel
from openai import AsyncOpenAI
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(title="Meeting Summarizer")
OPENROUTER_MODEL = os.getenv("OPENROUTER_MODEL")

# Инициализация клиента DeepSeek
api_key = os.getenv("OPENROUTER_API_KEY")
client = AsyncOpenAI(
    api_key=api_key,
    base_url="https://openrouter.ai/api/v1"
)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
app.mount("/static", StaticFiles(directory=os.path.join(BASE_DIR, "static")), name="static")

class MeetingRequest(BaseModel):
    text: str

SYSTEM_PROMPT = """
Ты — ассистент, который анализирует расшифровки рабочих встреч.
Твоя задача — выделить краткое резюме и список конкретных задач.

СТРОГИЕ ПРАВИЛА:
1. Верни ответ строго в формате JSON со следующей структурой:
{
  "summary": "Краткое резюме сути встречи (1-3 предложения)",
  "tasks": [
    {
      "task": "Суть задачи",
      "assignee": "Имя ответственного или null, если не указан",
      "deadline": "Срок выполнения или null, если не указан"
    }
  ]
}
2. Указывай ответственного (assignee) и срок (deadline) ТОЛЬКО в том случае, если они прямо названы для этой задачи на встрече. Не додумывай их.
3. Не путай общий срок релиза или проекта со сроком конкретной задачи сотрудника. Например, если сказали «выпустим версию в пятницу, Аня сделает макет», то пятница относится к релизу (в резюме), а у задачи Ани срок null.
4. Если на встрече не обсуждались задачи, верни пустой массив "tasks": [].
5. Пиши на русском языке, чётко и по делу.
"""

@app.post("/api/summarize")
async def summarize_meeting(request: MeetingRequest):
    cleaned_text = request.text.strip()
    if not cleaned_text:
        raise HTTPException(status_code=400, detail="Текст встречи не может быть пустым.")

    if not api_key:
        raise HTTPException(status_code=500, detail="На сервере не настроен API-ключ OpenRouter.")

    try:
        response = await client.chat.completions.create(
            model=OPENROUTER_MODEL,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": f"Текст встречи:\n\n{cleaned_text}"}
            ],
            response_format={"type": "json_object"},
            temperature=0.2,
            timeout=60.0
        )

        raw_content = response.choices[0].message.content
        result = json.loads(raw_content)

        return {
            "summary": result.get("summary", "Не удалось сформировать резюме."),
            "tasks": result.get("tasks", [])
        }

    except json.JSONDecodeError:
        raise HTTPException(status_code=502, detail="Модель вернула некорректный формат данных. Попробуйте ещё раз.")
    except Exception as e:
        print(f"OpenRouter API Error: {e}")
        raise HTTPException(status_code=502, detail="Не удалось связаться с сервисом ИИ. Попробуйте повторить запрос.")


@app.get("/")
async def read_index():
    return FileResponse("static/index.html")
