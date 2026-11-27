document.addEventListener("DOMContentLoaded", () => {
    const display = document.getElementById("pomo-timer");
    const toggleBtn = document.getElementById("pomo-toggle");
    const resetBtn = document.getElementById("pomo-reset");
    const progressFill = document.getElementById("pomo-progress");
    const tabs = document.querySelectorAll(".pomo-tab");

    const STORAGE_KEY = "specter_pomo_state";

    let currentMinutes = 60;
    let totalSeconds = currentMinutes * 60;
    let timeLeft = totalSeconds;
    let endTime = null;
    let timerId = null;

    function saveState() {
        const state = {
            currentMinutes,
            totalSeconds,
            timeLeft,
            endTime,
            isRunning: Boolean(timerId),
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }

    function updateUI() {
        const mins = Math.floor(timeLeft / 60);
        const secs = timeLeft % 60;
        const formatted = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

        display.textContent = formatted;
        document.title = timerId
            ? `${formatted} — Specter`
            : "Specter — Интеллектуальный ассистент продуктивности";

        const percent = ((totalSeconds - timeLeft) / totalSeconds) * 100;
        progressFill.style.width = `${Math.min(100, Math.max(0, percent))}%`;
    }

    function playNotificationSound() {
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            if (ctx.state === "suspended") ctx.resume();

            const pattern = [
                { freq: 659.25, time: 0.00, dur: 0.35 },
                { freq: 880.00, time: 0.14, dur: 0.65 },
                { freq: 659.25, time: 0.90, dur: 0.35 },
                { freq: 880.00, time: 1.04, dur: 0.85 },
            ];

            pattern.forEach(({ freq, time, dur }) => {
                const start = ctx.currentTime + time;
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();

                osc.type = "sine";
                osc.frequency.setValueAtTime(freq, start);

                gain.gain.setValueAtTime(0.001, start);
                gain.gain.linearRampToValueAtTime(0.18, start + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

                osc.connect(gain);
                gain.connect(ctx.destination);

                osc.start(start);
                osc.stop(start + dur);
            });
        } catch (e) {}
    }

    function stopTimer(shouldSave = true) {
        clearInterval(timerId);
        timerId = null;
        endTime = null;
        toggleBtn.textContent = "Старт";
        toggleBtn.classList.remove("is-running");
        if (shouldSave) saveState();
    }

    function startInterval() {
        toggleBtn.textContent = "Пауза";
        toggleBtn.classList.add("is-running");

        timerId = setInterval(() => {
            const remaining = Math.ceil((endTime - Date.now()) / 1000);

            if (remaining > 0) {
                timeLeft = remaining;
                updateUI();
            } else {
                timeLeft = 0;
                stopTimer(false);
                updateUI();
                localStorage.removeItem(STORAGE_KEY);
                playNotificationSound();
                window.dispatchEvent(new Event("pomodoro:completed"));

            }
        }, 250); // Проверка 4 раза в секунду для плавности и точности
    }

    function restoreState() {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;

        try {
            const state = JSON.parse(raw);
            currentMinutes = state.currentMinutes || 60;
            totalSeconds = state.totalSeconds || currentMinutes * 60;

            tabs.forEach((tab) => {
                const isMatch = parseInt(tab.dataset.minutes, 10) === currentMinutes;
                tab.classList.toggle("active", isMatch);
            });

            if (state.isRunning && state.endTime) {
                const remaining = Math.ceil((state.endTime - Date.now()) / 1000);
                if (remaining > 0) {
                    timeLeft = remaining;
                    endTime = state.endTime;
                    startInterval();
                } else {
                    // Время вышло, пока пользователь был на другой странице
                    timeLeft = totalSeconds;
                    localStorage.removeItem(STORAGE_KEY);
                }
            } else {
                // Таймер стоял на паузе
                timeLeft = typeof state.timeLeft === "number" ? state.timeLeft : totalSeconds;
            }
        } catch (e) {
            localStorage.removeItem(STORAGE_KEY);
        }
    }

    toggleBtn.addEventListener("click", () => {
        if (timerId) {
            stopTimer(true);
            updateUI();
        } else {
            if (timeLeft <= 0) timeLeft = totalSeconds;
            endTime = Date.now() + timeLeft * 1000;
            startInterval();
            saveState();
        }
    });

    resetBtn.addEventListener("click", () => {
        stopTimer(false);
        timeLeft = totalSeconds;
        localStorage.removeItem(STORAGE_KEY);
        updateUI();
    });

    tabs.forEach((tab) => {
        tab.addEventListener("click", () => {
            tabs.forEach((t) => t.classList.remove("active"));
            tab.classList.add("active");

            stopTimer(false);
            currentMinutes = parseInt(tab.dataset.minutes, 10);
            totalSeconds = currentMinutes * 60;
            timeLeft = totalSeconds;
            localStorage.removeItem(STORAGE_KEY);
            updateUI();
        });
    });

    restoreState();
    updateUI();
});
