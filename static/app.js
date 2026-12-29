const transcriptInput = document.getElementById("transcript");
const submitBtn = document.getElementById("submitBtn");
const btnText = document.getElementById("btnText");
const btnSpinner = document.getElementById("btnSpinner");
const exampleBtn = document.getElementById("exampleBtn");
const clearBtn = document.getElementById("clearBtn");
const charCount = document.getElementById("charCount");

const errorBox = document.getElementById("errorBox");
const errorText = document.getElementById("errorText");
const retryBtn = document.getElementById("retryBtn");

const emptyState = document.getElementById("emptyState");
const loadingState = document.getElementById("loadingState");
const resultContent = document.getElementById("resultContent");
const summaryText = document.getElementById("summaryText");
const tasksList = document.getElementById("tasksList");
const noTasksMessage = document.getElementById("noTasksMessage");
const copyBtn = document.getElementById("copyBtn");

const EXAMPLE_TEXT = "Договорились выпустить первую версию в пятницу. Аня подготовит макет, Борис проверит форму.";

// Обновление счётчика символов и видимости кнопки "Очистить"
transcriptInput.addEventListener("input", () => {
    const len = transcriptInput.value.length;
    charCount.textContent = `${len} симв.`;
    clearBtn.classList.toggle("hidden", len === 0);

    // Снимаем ошибку валидации при вводе текста
    if (transcriptInput.value.trim().length > 0) {
        hideError();
    }
});

exampleBtn.addEventListener("click", () => {
    transcriptInput.value = EXAMPLE_TEXT;
    transcriptInput.dispatchEvent(new Event("input"));
    transcriptInput.focus();
});

clearBtn.addEventListener("click", () => {
    transcriptInput.value = "";
    transcriptInput.dispatchEvent(new Event("input"));
    hideError();
    transcriptInput.focus();
});

function showError(message, canRetry = false) {
    errorText.textContent = message;
    errorBox.classList.remove("hidden");
    retryBtn.classList.toggle("hidden", !canRetry);
    transcriptInput.classList.toggle("input-error", !canRetry);
}

function hideError() {
    errorBox.classList.add("hidden");
    retryBtn.classList.add("hidden");
    transcriptInput.classList.remove("input-error");
}

function setLoading(isLoading) {
    submitBtn.disabled = isLoading;
    btnText.textContent = isLoading ? "Обрабатываем..." : "Сформировать резюме";
    btnSpinner.classList.toggle("hidden", !isLoading);

    if (isLoading) {
        emptyState.classList.add("hidden");
        resultContent.classList.add("hidden");
        loadingState.classList.remove("hidden");
    } else {
        loadingState.classList.add("hidden");
    }
}

async function processMeeting() {
    const text = transcriptInput.value;

    // Клиентская валидация: пусто или только пробелы -> запрос на сервер не уходит
    if (!text || text.trim().length === 0) {
        showError("Пожалуйста, введите текст встречи перед запуском обработки.", false);
        transcriptInput.focus();
        return;
    }

    hideError();
    setLoading(true);

    try {
        const response = await fetch("/api/summarize", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.detail || "Произошла ошибка на сервере.");
        }

        renderResult(data);
    } catch (err) {
        // Текст в textarea сохраняется, показываем ошибку и кнопку повтора
        emptyState.classList.remove("hidden");
        showError(err.message || "Ошибка сети. Проверьте подключение и попробуйте снова.", true);
    } finally {
        setLoading(false);
    }
}

function renderResult(data) {
    summaryText.textContent = data.summary;
    tasksList.innerHTML = "";

    const tasks = Array.isArray(data.tasks) ? data.tasks : [];

    if (tasks.length === 0) {
        tasksList.classList.add("hidden");
        noTasksMessage.classList.remove("hidden");
    } else {
        noTasksMessage.classList.add("hidden");
        tasksList.classList.remove("hidden");

        tasks.forEach((item) => {
            const li = document.createElement("li");
            li.className = "task-item";

            const title = document.createElement("div");
            title.className = "task-title";
            title.textContent = item.task;
            li.appendChild(title);

            // Отображаем ответственного и срок ТОЛЬКО если они указаны
            if (item.assignee || item.deadline) {
                const meta = document.createElement("div");
                meta.className = "task-meta";

                if (item.assignee) {
                    const assigneeBadge = document.createElement("span");
                    assigneeBadge.className = "meta-badge";
                    assigneeBadge.textContent = `Ответственный: ${item.assignee}`;
                    meta.appendChild(assigneeBadge);
                }

                if (item.deadline) {
                    const deadlineBadge = document.createElement("span");
                    deadlineBadge.className = "meta-badge deadline";
                    deadlineBadge.textContent = `Срок: ${item.deadline}`;
                    meta.appendChild(deadlineBadge);
                }

                li.appendChild(meta);
            }

            tasksList.appendChild(li);
        });
    }

    emptyState.classList.add("hidden");
    resultContent.classList.remove("hidden");
}

submitBtn.addEventListener("click", processMeeting);
retryBtn.addEventListener("click", processMeeting);

// Копирование результата в буфер обмена
copyBtn.addEventListener("click", async () => {
    const summary = summaryText.textContent;
    const taskNodes = tasksList.querySelectorAll(".task-item");
    let tasksText = "";

    if (taskNodes.length > 0) {
        tasksText = Array.from(taskNodes).map((node) => {
            const title = node.querySelector(".task-title").textContent;
            const badges = Array.from(node.querySelectorAll(".meta-badge")).map(b => b.textContent).join(", ");
            return badges ? `— ${title} (${badges})` : `— ${title}`;
        }).join("\n");
    } else {
        tasksText = "Задачи не обсуждались.";
    }

    const fullText = `Резюме встречи:\n${summary}\n\nЗадачи:\n${tasksText}`;
    await navigator.clipboard.writeText(fullText);

    const originalText = copyBtn.textContent;
    copyBtn.textContent = "Скопировано!";
    setTimeout(() => { copyBtn.textContent = originalText; }, 2000);
});
