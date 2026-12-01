document.addEventListener("DOMContentLoaded", () => {
    const modal = document.getElementById("step-detail-modal");
    if (!modal) return;

    const closeModalBtn = document.getElementById("close-step-modal-btn");
    const savePomaBtn = document.getElementById("save-step-desc-btn");
    const modalStatus = document.getElementById("pomo-modal-status");

    // Функция получения CSRF-токена из cookie браузера
    function getCookie(name) {
        let cookieValue = null;
        if (document.cookie && document.cookie !== "") {
            const cookies = document.cookie.split(";");
            for (let i = 0; i < cookies.length; i++) {
                const cookie = cookies[i].trim();
                if (cookie.substring(0, name.length + 1) === (name + "=")) {
                    cookieValue = decodeURIComponent(cookie.substring(name.length + 1));
                    break;
                }
            }
        }
        return cookieValue;
    }

    function openPomaModal() {
        isAwaitingBreak = true;
        if (modalStatus) modalStatus.textContent = "";
        modal.classList.add("active");
    }

    function closePomaModal() {
        modal.classList.remove("active");
        if (isAwaitingBreak) {
            isAwaitingBreak = false;
            window.dispatchEvent(new Event("pomodoro:startBreak"));
        }
    }



    window.addEventListener("pomodoro:completed", openPomaModal);


    if (closeModalBtn) {
        closeModalBtn.addEventListener("click", closePomaModal);
    }

    modal.addEventListener("click", (e) => {
        if (e.target === modal) closePomaModal();
    });

    if (savePomaBtn) {
        savePomaBtn.addEventListener("click", async () => {
            const selected = document.querySelector('input[name="selected_item"]:checked');
            if (!selected) {
                if (modalStatus) modalStatus.textContent = "Выберите предмет из списка";
                return;
            }

            const apiUrl = modal.dataset.apiUrl;
            const csrfToken = getCookie("csrftoken") || modal.querySelector('input[name="csrfmiddlewaretoken"]')?.value;

            savePomaBtn.disabled = true;
            savePomaBtn.textContent = "Сохраняем...";

            try {
                const response = await fetch(apiUrl, {
                    method: "POST",
                    credentials: "same-origin",
                    headers: {
                        "Content-Type": "application/json",
                        "X-CSRFToken": csrfToken,
                    },
                    body: JSON.stringify({
                        item_id: Number(selected.value),
                    }),
                });

                const result = await response.json();

                if (response.ok && result.status === "ok") {
                    if (modalStatus) modalStatus.textContent = `✅ Добавлено в «${result.item_name}»!`;
                    setTimeout(() => {
                        closePomaModal();
                        savePomaBtn.disabled = false;
                        savePomaBtn.textContent = "Сохранить Poma";
                    }, 900);
                } else {
                    if (modalStatus) modalStatus.textContent = result.message || "Ошибка при сохранении";
                    savePomaBtn.disabled = false;
                    savePomaBtn.textContent = "Сохранить Poma";
                }
            } catch (err) {
                if (modalStatus) modalStatus.textContent = "Ошибка сети или сессии";
                savePomaBtn.disabled = false;
                savePomaBtn.textContent = "Сохранить Poma";
            }
        });
    }
});
