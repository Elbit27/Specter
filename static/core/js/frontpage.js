document.addEventListener("DOMContentLoaded", () => {
    const display = document.getElementById("pomo-timer");
    const toggleBtn = document.getElementById("pomo-toggle");
    const resetBtn = document.getElementById("pomo-reset");
    const progressFill = document.getElementById("pomo-progress");
    const tabs = document.querySelectorAll(".pomo-tab");

    const STORAGE_KEY = "specter_pomo_state";
    const CYCLE_KEY = 'specter_pomo_cycle'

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

            const step = 0.22; // Темп (интервал между нотами в секундах)
            const pattern = [
                { freq: 659.25, time: step * 0, dur: 0.30 }, // Ми (E5)
                { freq: 622.25, time: step * 1, dur: 0.30 }, // Ре# (D#5)
                { freq: 659.25, time: step * 2, dur: 0.30 }, // Ми (E5)
                { freq: 622.25, time: step * 3, dur: 0.30 }, // Ре# (D#5)
                { freq: 659.25, time: step * 4, dur: 0.30 }, // Ми (E5)
                { freq: 493.88, time: step * 5, dur: 0.30 }, // Си (B4)
                { freq: 587.33, time: step * 6, dur: 0.30 }, // Ре (D5)
                { freq: 523.25, time: step * 7, dur: 0.30 }, // До (C5)
                { freq: 440.00, time: step * 8, dur: 0.95 }, // Ля (A4) — финальная протяжная нота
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

    function switchModeByIndex(tabIndex, autoStart = true) {
        const targetTab = tabs[tabIndex] || tabs[0];
        currentMinutes = targetTab ? Number(targetTab.dataset.minutes) : 60;
        totalSeconds = currentMinutes * 60;
        timeLeft = totalSeconds;

        tabs.forEach((tab, idx) => {
            tab.classList.toggle("active", idx === tabIndex);
        });

        if (autoStart) {
            endTime = Date.now() + timeLeft * 1000;
            startInterval();
            saveState();
        } else {
            localStorage.removeItem(STORAGE_KEY);
        }

        updateUI();
    }

    function startNextBreak() {
        const completedCount = (Number(localStorage.getItem(CYCLE_KEY)) || 0) + 1;
        localStorage.setItem(CYCLE_KEY, String(completedCount));

        const breakTabIndex = completedCount % 3 === 0 ? 2 : 1;
        switchModeByIndex(breakTabIndex, true);
    }

    // Слушаем закрытие модалки (после сохранения или крестика) -> запускаем перерыв
    window.addEventListener("pomodoro:startBreak", startNextBreak);

    function startInterval() {
        toggleBtn.textContent = "Пауза";
        toggleBtn.classList.add("is-running");

        timerId = setInterval(() => {
            const remaining = Math.ceil((endTime - Date.now()) / 1000);

            if (remaining > 0) {
                timeLeft = remaining;
                updateUI();
            } else {
                const finishedMinutes = currentMinutes;
                timeLeft = 0;
                stopTimer(false);
                updateUI();
                localStorage.removeItem(STORAGE_KEY);
                playNotificationSound();

                if (finishedMinutes === 60) {
                    window.dispatchEvent(new CustomEvent("pomodoro:completed"));
                } else {
                    switchModeByIndex(0, true);
                }
            }
        }, 250);
    }

    function restoreState() {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;

        try {
            const state = JSON.parse(raw);
            currentMinutes = Number(state.currentMinutes) || 60;
            totalSeconds = Number(state.totalSeconds) || currentMinutes * 60;

            tabs.forEach((tab) => {
                const isMatch = Number(tab.dataset.minutes) === currentMinutes;
                tab.classList.toggle("active", isMatch);
            });

            if (state.isRunning && state.endTime) {
                const remaining = Math.ceil((state.endTime - Date.now()) / 1000);
                if (remaining > 0) {
                    timeLeft = remaining;
                    endTime = state.endTime;
                    startInterval();
                } else {
                    switchToPomodoro(false);
                }
            } else {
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
            currentMinutes = Number(tab.dataset.minutes);
            totalSeconds = currentMinutes * 60;
            timeLeft = totalSeconds;
            localStorage.removeItem(STORAGE_KEY);
            updateUI();
        });
    });

    restoreState();
    updateUI();
});
