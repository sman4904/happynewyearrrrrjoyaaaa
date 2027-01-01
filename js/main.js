/* =========================================================
   NEW YEAR 2027 — MASTER EXPERIENCE CONTROLLER (main.js)

   SCENES
     0. Welcome
     1. Lantern & Personal Note
     2. Fireworks
     3. Wishes & Promises
     4. Champagne Toast
     5. Pull & Reveal
     6. Memories
     7. Final Romantic Message

   main.js is the ONLY scene orchestrator:
     • stops every module + timer whenever a scene is left
     • enters the next scene and starts exactly one module
     • unlocks buttons from real completion events
     • owns the pull-and-reveal interaction
   ========================================================= */

(() => {
    "use strict";

    /* =====================================================
       1. CONFIGURATION
    ===================================================== */

    const CONFIG = {
        scenes: {
            welcome: 0,
            lantern: 1,
            fireworks: 2,
            promises: 3,
            champagne: 4,
            reveal: 5,
            gallery: 6,
            final: 7
        },

        timings: {
            promisesButton: 6750,   // matches the CSS wish timeline (ends ~6.35s)
            revealEnableDelay: 1000 // ~1s after the thread snaps (flip lasts 1.05s)
        },
        /* Gallery: "Read my last message" unlocks from the
           "newyear:gallerycomplete" event (all six cards collected). */

        music: {
            /* Perceptual default (47% on the slider → 0.47² ≈ 0.22 real gain)
               so the background song sounds softly ~half loud, never overpowering. */
            defaultPercent: 47,
            loop: true,
            mutedKey: "newyear2027.musicMuted",
            volumeKey: "newyear2027.musicPercent"
        }
    };

    const REVEAL_TEXT = {
        initial: "Pull the little heart down to see what's inside.",
        revealed: "Seriously, the prettiest girl — those eyes are unreal ♡"
    };

    const REDUCED_MOTION = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches;

    /* =====================================================
       2. HELPERS
    ===================================================== */

    const $ = (selector, parent = document) => parent.querySelector(selector);
    const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
    const lerp = (a, b, t) => a + (b - a) * t;

    const easeInOutCubic = t =>
        t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    /* =====================================================
       3. ELEMENT REFERENCES
    ===================================================== */

    const ELEMENTS = {
        // Welcome
        startButton: $("#start-button"),

        // Lantern
        noteContent: $("#note-content"),
        noteButton: $("#note-next-button"),

        // Fireworks
        fireworksScreen: $("#fireworks-screen"),
        fireworksIntro: $("#fireworks-intro"),
        rocketStage: $("#rocket-stage"),
        rocketHint: $("#rocket-hint"),
        fireworksButton: $("#fireworks-next-button"),

        // Promises
        promiseContent: $(".promise-content"),
        promiseButton: $("#promise-next-button"),

        // Gallery
        galleryButton: $("#gallery-next-button"),

        // Champagne
        toastMessage: $("#toast-message"),
        toastButton: $("#toast-next-button"),

        // Reveal
        revealStage: $("#reveal-stage"),
        revealHandle: $("#reveal-handle"),
        revealThread: $("#reveal-thread"),
        revealInstruction: $("#reveal-instruction"),
        revealButton: $("#reveal-next-button"),

        // Final
        finalContent: $("#final-content"),

        // Audio
        music: $("#background-music"),
        musicToggle: $("#music-toggle"),
        musicVolume: $("#music-volume"),
        musicVolumeLabel: $("#music-volume-label")
    };

    /* =====================================================
       4. STATE
    ===================================================== */

    const STATE = {
        initialized: false,
        currentScene: 0,
        timers: new Set(),
        musicStarted: false,
        musicMuted: false,
        musicPercent: CONFIG.music.defaultPercent
    };

    /* =====================================================
       5. TIMERS (all cleared when leaving a scene)
    ===================================================== */

    function schedule(callback, delay) {
        const id = window.setTimeout(() => {
            STATE.timers.delete(id);
            callback();
        }, REDUCED_MOTION ? 0 : delay);

        STATE.timers.add(id);
        return id;
    }

    function clearTimers() {
        STATE.timers.forEach(id => window.clearTimeout(id));
        STATE.timers.clear();
    }

    /* =====================================================
       6. BUTTONS & MODULE SAFETY
    ===================================================== */

    const GATED_BUTTONS = [
        ELEMENTS.noteButton,
        ELEMENTS.fireworksButton,
        ELEMENTS.promiseButton,
        ELEMENTS.galleryButton,
        ELEMENTS.toastButton,
        ELEMENTS.revealButton
    ].filter(Boolean);

    function setButtonEnabled(button, enabled) {
        if (!button) return;
        button.disabled = !enabled;
        button.setAttribute("aria-disabled", String(!enabled));
    }

    function initializeButtonStates() {
        GATED_BUTTONS.forEach(button => setButtonEnabled(button, false));
        setButtonEnabled(ELEMENTS.startButton, true);
    }

    function callModule(name, method) {
        const module = window[name];

        if (!module || typeof module[method] !== "function") {
            return false;
        }

        try {
            module[method]();
            return true;
        } catch (error) {
            console.warn(`[Main] ${name}.${method}() failed:`, error);
            return false;
        }
    }

    /* Sound cues are optional: a missing or blocked audio device must
       never interrupt the story. The animation engines call SoundFX
       themselves at each visual beat; main.js cues the UI moments. */
    function soundCue(name, ...args) {
        const fx = window.SoundFX;
        if (!fx || typeof fx[name] !== "function") return;
        try {
            fx[name](...args);
        } catch (error) {
            /* sound is optional */
        }
    }

    function stopSceneModules() {
        callModule("LanternFX", "stop");
        callModule("ChampagneFX", "stop");
        callModule("Fireworks3D", "stop");
        callModule("MemoryGallery", "stop");
        stopReveal();
    }

    /* =====================================================
       7. MUSIC (separate button + soft perceptual volume)
    ===================================================== */

    /* Human hearing is logarithmic: linear 0.5 sounds ~80% loud.
       Mapping slider² makes 47% play at ~0.22 linear gain (~half perceived). */
    function percentToGain(percent) {
        const clamped = clamp(Number(percent), 0, 100) / 100;
        return Math.max(0, Math.min(1, clamped * clamped));
    }

    function applyMusicVolume() {
        const music = ELEMENTS.music;
        if (music) {
            music.volume = STATE.musicMuted ? 0 : percentToGain(STATE.musicPercent);
            music.muted = STATE.musicMuted;
        }
        if (ELEMENTS.musicVolume) {
            ELEMENTS.musicVolume.value = String(Math.round(STATE.musicPercent));
        }
        if (ELEMENTS.musicVolumeLabel) {
            ELEMENTS.musicVolumeLabel.textContent = `${Math.round(STATE.musicPercent)}%`;
        }
    }

    function updateMusicButton() {
        const button = ELEMENTS.musicToggle;
        if (!button) return;

        const isOff = STATE.musicMuted || STATE.musicPercent <= 0;
        button.classList.toggle("is-muted", isOff);
        button.setAttribute("aria-pressed", String(!isOff));
        button.setAttribute(
            "aria-label",
            isOff
                ? "Background song muted — tap to turn on"
                : "Background song on — tap to mute"
        );
        button.setAttribute(
            "title",
            isOff ? "Background song off" : `Background song on (${Math.round(STATE.musicPercent)}%)`
        );
    }

    function saveMusicPrefs() {
        try {
            window.localStorage.setItem(CONFIG.music.mutedKey, STATE.musicMuted ? "1" : "0");
            window.localStorage.setItem(CONFIG.music.volumeKey, String(Math.round(STATE.musicPercent)));
        } catch (error) {
            /* storage may be blocked */
        }
    }

    function readMusicPrefs() {
        try {
            const muted = window.localStorage.getItem(CONFIG.music.mutedKey);
            if (muted === "1") STATE.musicMuted = true;

            const savedVol = window.localStorage.getItem(CONFIG.music.volumeKey);
            if (savedVol !== null) {
                const parsed = Number(savedVol);
                if (Number.isFinite(parsed)) {
                    STATE.musicPercent = clamp(parsed, 0, 100);
                }
            }
        } catch (error) {
            /* ignore */
        }
    }

    function initializeMusicControls() {
        readMusicPrefs();
        applyMusicVolume();
        updateMusicButton();

        const music = ELEMENTS.music;
        if (music) {
            music.loop = CONFIG.music.loop;
            music.addEventListener("play", applyMusicVolume);
            music.addEventListener("canplay", applyMusicVolume);
        }

        ELEMENTS.musicToggle?.addEventListener("click", event => {
            event.preventDefault();
            STATE.musicMuted = !STATE.musicMuted;
            applyMusicVolume();
            updateMusicButton();
            saveMusicPrefs();

            if (!STATE.musicMuted && music) {
                if (music.paused) {
                    const p = music.play();
                    if (p && typeof p.then === "function") {
                        p.then(() => { STATE.musicStarted = true; }).catch(() => {});
                    }
                }
            } else if (music && !music.paused) {
                music.pause();
            }
        });

        ELEMENTS.musicVolume?.addEventListener("input", event => {
            const next = clamp(Number(event.target.value), 0, 100);
            STATE.musicPercent = next;
            if (next > 0 && STATE.musicMuted) {
                STATE.musicMuted = false;
            }
            applyMusicVolume();
            updateMusicButton();
            saveMusicPrefs();

            if (!STATE.musicMuted && music && music.paused) {
                const p = music.play();
                if (p && typeof p.then === "function") {
                    p.then(() => { STATE.musicStarted = true; }).catch(() => {});
                }
            }
        });
    }

    function startMusic() {
        /* The same first gesture also unlocks the Web Audio graph */
        soundCue("unlock");

        const music = ELEMENTS.music;

        if (!music) return;

        music.loop = CONFIG.music.loop;
        applyMusicVolume();

        if (STATE.musicMuted || STATE.musicStarted) return;

        try {
            const playback = music.play();

            if (playback && typeof playback.then === "function") {
                playback
                    .then(() => {
                        STATE.musicStarted = true;
                        applyMusicVolume();
                        console.log("[Main] Background music started.");
                    })
                    .catch(error => {
                        console.warn(
                            "[Main] Music playback is unavailable:",
                            error && error.message ? error.message : error
                        );
                    });
            } else {
                STATE.musicStarted = true;
            }
        } catch (error) {
            console.warn("[Main] Music playback failed:", error);
        }
    }

    function stopMusic() {
        const music = ELEMENTS.music;
        if (!music) return;

        try {
            music.pause();
        } catch (error) {
            /* nothing to do */
        }
    }

    /* =====================================================
       8. NAVIGATION
    ===================================================== */

    function navigateTo(sceneIndex) {
        if (!window.SceneNavigator) {
            console.warn("[Main] SceneNavigator is unavailable.");
            return false;
        }

        return window.SceneNavigator.goTo(sceneIndex);
    }

    /* =====================================================
       9. SCENE 0 — WELCOME
    ===================================================== */

    function enterWelcomeScene() {
        setButtonEnabled(ELEMENTS.startButton, true);
    }

    /* =====================================================
       10. SCENE 1 — LANTERN & NOTE
    ===================================================== */

    function revealNote() {
        if (STATE.currentScene !== CONFIG.scenes.lantern) return;

        ELEMENTS.noteContent?.classList.add("note-visible");
        setButtonEnabled(ELEMENTS.noteButton, true);
        console.log("[Main] Lantern note revealed.");
    }

    function enterLanternScene() {
        setButtonEnabled(ELEMENTS.noteButton, false);
        ELEMENTS.noteContent?.classList.remove("note-visible");

        const started = callModule("LanternFX", "start");

        if (!started) {
            /* Never leave the story stuck if a module is missing */
            schedule(revealNote, 800);
        }
    }

    /* =====================================================
       11. SCENE 2 — FIREWORKS (DARK CITY, TAP ONE BY ONE)
       Each tap on the floating pill over the active rocket
       launches that single rocket with real physics across
       the dark city skyline. After the third rocket bursts
       and its wish fades, the story moves automatically to
       Scene 4 (Wishes & Promises).
    ===================================================== */

    const ROCKET_PROMPTS = [
        "Tap the rocket to light it up",
        "Tap again for the next rocket",
        "One last tap"
    ];

    function showRocketTap(detail) {
        const stage = ELEMENTS.rocketStage;
        const hint = ELEMENTS.rocketHint;
        if (!stage) return;

        const idx = Number.isInteger(detail && detail.index) ? detail.index : 0;
        const total = Number.isInteger(detail && detail.total) ? detail.total : 3;
        const text = ROCKET_PROMPTS[idx] || "Tap the rocket to light it up";

        if (hint) hint.textContent = text;
        stage.setAttribute("aria-label", `${text} (${idx + 1} of ${total})`);
        stage.classList.add("is-awaiting-tap");
    }

    function hideRocketTap() {
        ELEMENTS.rocketStage?.classList.remove("is-awaiting-tap");
    }

    function enterFireworksScene() {
        ELEMENTS.fireworksIntro?.classList.remove("is-hidden");
        hideRocketTap();

        const armed = callModule("Fireworks3D", "arm");

        if (!armed) {
            schedule(() => {
                if (STATE.currentScene === CONFIG.scenes.fireworks) {
                    navigateTo(CONFIG.scenes.promises);
                }
            }, 1400);
        }
    }

    function lightNextRocket() {
        const index = CONFIG.scenes.fireworks;
        if (STATE.currentScene !== index) return;

        const stage = ELEMENTS.rocketStage;
        if (stage && !stage.classList.contains("is-awaiting-tap")) return;

        hideRocketTap();
        ELEMENTS.fireworksIntro?.classList.add("is-hidden");

        const launched = callModule("Fireworks3D", "lightNext");
        if (!launched) {
            schedule(() => {
                if (STATE.currentScene === index) {
                    navigateTo(CONFIG.scenes.promises);
                }
            }, 1200);
        }
    }

    /* =====================================================
       12. SCENE 3 — WISHES & PROMISES
    ===================================================== */

    function enterPromiseScene() {
        const index = CONFIG.scenes.promises;

        setButtonEnabled(ELEMENTS.promiseButton, false);

        const content = ELEMENTS.promiseContent;

        if (content) {
            content.classList.remove("animate");
            void content.offsetWidth;
            content.classList.add("animate");
        }

        schedule(() => {
            if (STATE.currentScene !== index) return;
            setButtonEnabled(ELEMENTS.promiseButton, true);
            console.log("[Main] Promise sequence completed.");
        }, CONFIG.timings.promisesButton);
    }

    /* =====================================================
       13. SCENE 6 — MEMORIES
    ===================================================== */

    function enterGalleryScene() {
        const index = CONFIG.scenes.gallery;

        setButtonEnabled(ELEMENTS.galleryButton, false);

        const started = callModule("MemoryGallery", "play");

        if (!started) {
            /* Engine missing or failed: initialize and try once more.
               If the gallery still cannot play, unlock Continue with a
               fallback timer so the story never gets stuck. */
            callModule("MemoryGallery", "initialize");

            if (!callModule("MemoryGallery", "play")) {
                schedule(() => {
                    if (STATE.currentScene !== index) return;
                    setButtonEnabled(ELEMENTS.galleryButton, true);
                    console.log("[Main] Gallery fallback ready.");
                }, 900);
            }
        }
        /* Normal path: "newyear:gallerycomplete" unlocks the button once
           every mystery box has been revealed and collected. */
    }

    /* =====================================================
       14. SCENE 4 — CHAMPAGNE TOAST
    ===================================================== */

    function enterChampagneScene() {
        const index = CONFIG.scenes.champagne;

        setButtonEnabled(ELEMENTS.toastButton, false);
        ELEMENTS.toastMessage?.classList.remove("visible");

        const started = callModule("ChampagneFX", "start");

        if (!started) {
            ELEMENTS.toastMessage?.classList.add("visible");
            schedule(() => {
                if (STATE.currentScene !== index) return;
                setButtonEnabled(ELEMENTS.toastButton, true);
            }, 1200);
        }
    }

    /* =====================================================
       15. SCENE 5 — PULL & REVEAL
       One rAF-driven state machine owns handle, thread, sway,
       tension, snap, fall and flip timing.
    ===================================================== */

    const reveal = {
        active: false,
        revealed: false,
        dragging: false,
        pointerId: null,
        startY: 0,
        dragStartPull: 0,

        pull: 0,
        target: 0,
        velocity: 0,
        keyboardTarget: 0,
        manualHold: 0,

        mode: "idle", // idle | drag | spring | auto | snap | done
        autoT: 0,
        autoStart: 0,
        autoTarget: 0,
        autoDur: 0.6,

        snapT: 0,
        snapStartPull: 0,
        snapX: 0,
        snapRot: 0,
        doneT: 0,

        time: 0,
        lastX: 0,
        lastRot: 0,

        rafId: null,
        lastTs: null,

        cardW: 160,
        cardH: 198,
        threadRest: 60,
        anchorY: 42,
        threshold: 110,
        maxPull: 150
    };

    function readRevealMetrics() {
        const handle = ELEMENTS.revealHandle;
        const thread = ELEMENTS.revealThread;
        const stage = ELEMENTS.revealStage;

        if (!handle || !stage) return;

        /* Measure the CSS-defined resting sizes (inline JS values cleared) */
        if (thread) thread.style.height = "";

        const cardW = handle.offsetWidth || 160;
        const cardH = handle.offsetHeight || Math.round(cardW * 1.24);
        const threadRest = thread ? (thread.offsetHeight || 60) : 60;
        const anchorY = Math.max(0, handle.offsetTop - threadRest);

        reveal.cardW = cardW;
        reveal.cardH = cardH;
        reveal.threadRest = threadRest;
        reveal.anchorY = anchorY;

        reveal.threshold = clamp(cardH * 0.62, 84, 118);
        reveal.maxPull = Math.max(
            reveal.threshold + 26,
            clamp(cardH * 0.86, 120, 160)
        );
    }

    function stopRevealLoop() {
        if (reveal.rafId !== null) {
            cancelAnimationFrame(reveal.rafId);
            reveal.rafId = null;
        }
        reveal.lastTs = null;
    }

    function resetReveal() {
        stopRevealLoop();

        reveal.active = false;
        reveal.revealed = false;
        reveal.dragging = false;
        reveal.pointerId = null;

        reveal.pull = 0;
        reveal.target = 0;
        reveal.velocity = 0;
        reveal.keyboardTarget = 0;
        reveal.manualHold = 0;

        reveal.mode = "idle";
        reveal.autoT = 0;
        reveal.snapT = 0;
        reveal.doneT = 0;
        reveal.time = 0;
        reveal.lastX = 0;
        reveal.lastRot = 0;

        const { revealStage, revealHandle, revealThread, revealInstruction } =
            ELEMENTS;

        revealStage?.classList.remove("thread-snapped");
        revealStage?.style.removeProperty("height");

        revealHandle?.classList.remove("dragging", "revealed");
        revealHandle?.setAttribute(
            "aria-label",
            "Pull the card down to reveal the photograph"
        );

        revealThread?.classList.remove("taut", "snapped");

        if (revealHandle) revealHandle.style.transform = "";
        if (revealThread) {
            revealThread.style.height = "";
            revealThread.style.transform = "";
        }

        if (revealInstruction) {
            revealInstruction.textContent = REVEAL_TEXT.initial;
        }

        setButtonEnabled(ELEMENTS.revealButton, false);
    }

    function stopReveal() {
        resetReveal();
    }

    function startReveal() {
        resetReveal();

        if (
            !ELEMENTS.revealStage ||
            !ELEMENTS.revealHandle ||
            !ELEMENTS.revealThread
        ) {
            schedule(() => setButtonEnabled(ELEMENTS.revealButton, true), 800);
            return;
        }

        readRevealMetrics();

        reveal.active = true;
        reveal.mode = "idle";
        reveal.lastTs = null;

        applyRevealFrame();
        reveal.rafId = requestAnimationFrame(revealFrame);
    }

    function triggerSnap() {
        if (!reveal.active || reveal.revealed) return;

        reveal.pull = clamp(reveal.pull, 0, reveal.maxPull);
        reveal.revealed = true;
        reveal.mode = "snap";
        reveal.snapT = 0;
        reveal.doneT = 0;
        reveal.snapStartPull = reveal.pull;
        reveal.snapX = reveal.lastX || 0;
        reveal.snapRot = reveal.lastRot || 0;

        reveal.velocity = 0;
        reveal.target = 0;
        reveal.keyboardTarget = 0;
        reveal.manualHold = 0;

        const handle = ELEMENTS.revealHandle;

        if (reveal.dragging) {
            reveal.dragging = false;

            if (
                handle &&
                reveal.pointerId !== null &&
                typeof handle.hasPointerCapture === "function" &&
                handle.hasPointerCapture(reveal.pointerId)
            ) {
                try {
                    handle.releasePointerCapture(reveal.pointerId);
                } catch (error) {
                    /* capture may already be gone */
                }
            }
        }

        reveal.pointerId = null;

        handle?.classList.remove("dragging");
        handle?.classList.add("revealed");
        handle?.setAttribute("aria-label", "Photograph revealed");

        ELEMENTS.revealThread?.classList.remove("taut");
        ELEMENTS.revealThread?.classList.add("snapped");
        ELEMENTS.revealStage?.classList.add("thread-snapped");

        soundCue("revealSnap");

        if (ELEMENTS.revealInstruction) {
            ELEMENTS.revealInstruction.textContent = REVEAL_TEXT.revealed;
        }

        /* Enable "Read my last message" once the downward fall + flip
           have played (instant under reduced motion). */
        schedule(() => {
            if (STATE.currentScene !== CONFIG.scenes.reveal) return;
            if (!reveal.active || !reveal.revealed) return;
            setButtonEnabled(ELEMENTS.revealButton, true);
            scrollRevealButtonIntoView();
            console.log("[Main] Reveal complete.");
        }, CONFIG.timings.revealEnableDelay);
    }

    /* On short viewports (landscape phones) the stage grows with the falling
       card, which can push the Continue button below the fold. Once the card
       has settled, glide the scene just enough to bring the button into view. */
    function scrollRevealButtonIntoView() {
        const button = ELEMENTS.revealButton;
        const scene = document.getElementById("reveal-screen");

        if (!button || !scene || STATE.currentScene !== CONFIG.scenes.reveal) {
            return;
        }

        const rect = button.getBoundingClientRect();
        const margin = 14;
        const overflow = rect.bottom - (window.innerHeight - margin);

        if (overflow <= 0) return;

        const maxScroll = scene.scrollHeight - scene.clientHeight;
        const target = Math.min(scene.scrollTop + overflow, maxScroll);

        if (target <= scene.scrollTop + 1) return;

        if (typeof scene.scrollTo === "function") {
            scene.scrollTo({
                top: target,
                behavior: REDUCED_MOTION ? "auto" : "smooth"
            });
        } else {
            scene.scrollTop = target;
        }
    }

    function springStep(dt) {
        const stiffness = 190;
        const damping = 17;
        const steps = Math.max(1, Math.ceil(dt / 0.008));
        const h = dt / steps;

        for (let i = 0; i < steps; i++) {
            const acceleration =
                -stiffness * (reveal.pull - reveal.target) -
                damping * reveal.velocity;

            reveal.velocity += acceleration * h;
            reveal.pull += reveal.velocity * h;
        }

        reveal.pull = clamp(reveal.pull, -6, reveal.maxPull + 12);

        if (
            Math.abs(reveal.pull - reveal.target) < 0.05 &&
            Math.abs(reveal.velocity) < 0.5
        ) {
            reveal.pull = reveal.target;
            reveal.velocity = 0;
        }
    }

    function updateReveal(dt) {
        reveal.time += dt;

        if (reveal.revealed) {
            if (reveal.mode === "snap") {
                reveal.snapT += dt;
                if (reveal.snapT >= 0.85) {
                    reveal.mode = "done";
                    reveal.doneT = 0;
                }
            } else if (reveal.mode === "done") {
                reveal.doneT += dt;
            }
            return;
        }

        if (reveal.mode === "drag") return;

        if (reveal.mode === "auto") {
            reveal.autoT += dt;

            const p = clamp(reveal.autoT / reveal.autoDur, 0, 1);
            const e = easeInOutCubic(p);

            reveal.pull = lerp(reveal.autoStart, reveal.autoTarget, e);
            reveal.velocity = 0;

            if (p >= 1) triggerSnap();
            return;
        }

        /* idle / spring: pull back to keyboardTarget while held, else 0 */
        if (reveal.manualHold > 0) {
            reveal.manualHold -= dt;

            if (reveal.manualHold <= 0) {
                reveal.manualHold = 0;
                reveal.keyboardTarget = 0;
            }
        }

        reveal.target = reveal.manualHold > 0 ? reveal.keyboardTarget : 0;
        springStep(dt);
    }

    function applyRevealFrame() {
        const handle = ELEMENTS.revealHandle;
        const thread = ELEMENTS.revealThread;
        const stage = ELEMENTS.revealStage;

        if (!handle) return;

        /* The stage grows with the card's downward travel so the instruction
           and button below are pushed down instead of being covered by it. */
        const baseHeight =
            reveal.anchorY + reveal.threadRest + reveal.cardH + 26;

        /* ---------- Still hanging on the thread ---------- */
        if (!reveal.revealed) {
            const tension = clamp(reveal.pull / reveal.threshold, 0, 1);

            const sway =
                Math.sin(reveal.time * 1.35) * 1.25 +
                Math.sin(reveal.time * 0.63 + 0.8) * 0.45;

            let x = Math.sin(reveal.time * 0.9 + 0.3) * (2.2 + 1.2 * tension);
            let rot =
                sway * (reveal.mode === "drag" || reveal.mode === "auto" ? 0.5 : 1) +
                tension * 1.3 * Math.sin(reveal.time * 2.0);

            /* Thread vibration grows as it nears snapping tension */
            const vibration = clamp((tension - 0.55) / 0.45, 0, 1);

            if (vibration > 0) {
                x += Math.sin(reveal.time * 58) * vibration * 1.15;
                rot += Math.sin(reveal.time * 47 + 1.3) * vibration * 0.9;
            }

            reveal.lastX = x;
            reveal.lastRot = rot;

            handle.style.transform =
                `translate3d(${x.toFixed(2)}px, ${reveal.pull.toFixed(2)}px, 0) ` +
                `rotate(${rot.toFixed(2)}deg)`;

            if (thread) {
                const vertical = reveal.threadRest + reveal.pull;
                const length = Math.hypot(vertical, x);
                const angle = (-Math.atan2(x, vertical) * 180) / Math.PI;

                thread.style.height = `${length.toFixed(2)}px`;
                thread.style.transform = `rotate(${angle.toFixed(2)}deg)`;
                thread.classList.toggle("taut", tension > 0.62);
            }

            if (stage) {
                stage.style.height =
                    `${(baseHeight + Math.max(0, reveal.pull)).toFixed(2)}px`;
            }

            return;
        }

        /* ---------- Snapped: fall, rebound, then rest with the photo ---------- */
        let x = 0;
        let y = reveal.snapStartPull;
        let rot = 0;
        let scale = 1;

        const finalY = reveal.snapStartPull + 46;

        if (reveal.mode === "snap") {
            const t = reveal.snapT;
            const DROP = 0.3;
            const SETTLE = 0.55;
            const dropTo = reveal.snapStartPull + 64;

            if (t < DROP) {
                /* Accelerating downward release */
                const p = clamp(t / DROP, 0, 1);
                const e = p * p;

                y = lerp(reveal.snapStartPull, dropTo, e);
                x = lerp(reveal.snapX, 0, e);
                rot = lerp(reveal.snapRot, 2.6, e);
                scale = 1 + 0.02 * e;
            } else {
                /* Soft rebound into the resting height */
                const p = clamp((t - DROP) / SETTLE, 0, 1);
                const e = 1 - Math.pow(1 - p, 3);

                y = lerp(dropTo, finalY, e);
                x = 0;
                rot = lerp(2.6, 0, e);
                scale = 1.02 + 0.045 * Math.sin(Math.PI * p);
            }
        } else {
            /* Gentle idle sway while the photograph is revealed */
            y = finalY + Math.sin(reveal.doneT * 1.5) * 2.2;
            x = Math.sin(reveal.doneT * 0.85) * 2.4;
            rot = Math.sin(reveal.doneT * 1.2) * 1.0;
        }

        handle.style.transform =
            `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) ` +
            `rotate(${rot.toFixed(2)}deg) scale(${scale.toFixed(3)})`;

        if (thread) {
            thread.classList.remove("taut");
            thread.classList.add("snapped");
        }

        if (stage) {
            stage.style.height =
                `${(baseHeight + Math.max(0, y)).toFixed(2)}px`;
        }
    }

    function revealFrame(timestamp) {
        if (!reveal.active) {
            reveal.rafId = null;
            return;
        }

        if (reveal.lastTs === null) reveal.lastTs = timestamp;

        const dt = Math.min((timestamp - reveal.lastTs) / 1000, 0.05);
        reveal.lastTs = timestamp;

        updateReveal(dt);
        applyRevealFrame();

        if (reveal.active) {
            reveal.rafId = requestAnimationFrame(revealFrame);
        } else {
            reveal.rafId = null;
        }
    }

    /* ---------- Reveal pointer controls ---------- */

    function onRevealPointerDown(event) {
        if (!reveal.active || reveal.revealed || reveal.dragging) return;
        if (event.pointerType === "mouse" && event.button !== 0) return;

        const handle = ELEMENTS.revealHandle;

        reveal.dragging = true;
        reveal.mode = "drag";
        reveal.pointerId = event.pointerId;
        reveal.startY = event.clientY;
        reveal.dragStartPull = reveal.pull;
        reveal.velocity = 0;

        handle?.classList.add("dragging");

        try {
            handle?.setPointerCapture(event.pointerId);
        } catch (error) {
            /* pointer capture is best-effort */
        }

        event.preventDefault();
    }

    function onRevealPointerMove(event) {
        if (
            !reveal.dragging ||
            event.pointerId !== reveal.pointerId ||
            !reveal.active ||
            reveal.revealed
        ) {
            return;
        }

        const raw = reveal.dragStartPull + (event.clientY - reveal.startY);

        reveal.pull = clamp(raw, 0, reveal.threshold * 1.25);
        reveal.target = reveal.pull;

        if (reveal.pull >= reveal.threshold) {
            triggerSnap();
            return;
        }

        if (event.cancelable) event.preventDefault();
    }

    function endRevealDrag(event) {
        if (!reveal.dragging) return;
        if (event && event.pointerId !== undefined &&
            event.pointerId !== reveal.pointerId) {
            return;
        }

        const handle = ELEMENTS.revealHandle;
        const id = reveal.pointerId;

        reveal.dragging = false;
        reveal.pointerId = null;
        handle?.classList.remove("dragging");

        if (
            id !== null &&
            handle &&
            typeof handle.hasPointerCapture === "function" &&
            handle.hasPointerCapture(id)
        ) {
            try {
                handle.releasePointerCapture(id);
            } catch (error) {
                /* ignore */
            }
        }

        if (reveal.revealed) return;

        if (reveal.pull >= reveal.threshold) {
            triggerSnap();
            return;
        }

        /* Released below threshold → spring back to rest */
        reveal.mode = "spring";
        reveal.target = 0;
        reveal.keyboardTarget = 0;
        reveal.manualHold = 0;
    }

    /* ---------- Reveal keyboard controls ---------- */

    function onRevealKeyDown(event) {
        if (!reveal.active || reveal.revealed) return;

        const key = event.key;

        if (key === "Enter" || key === " " || key === "Spacebar") {
            event.preventDefault();

            if (reveal.mode === "auto" || reveal.dragging) return;

            if (REDUCED_MOTION) {
                reveal.pull = reveal.threshold;
                triggerSnap();
                return;
            }

            reveal.mode = "auto";
            reveal.autoT = 0;
            reveal.autoStart = reveal.pull;
            reveal.autoTarget = Math.min(
                reveal.maxPull,
                Math.max(reveal.threshold + 14, reveal.pull + 20)
            );
            reveal.autoDur = 0.6;
            reveal.velocity = 0;
            reveal.keyboardTarget = 0;
            reveal.manualHold = 0;
            return;
        }

        if (key === "ArrowDown" || key === "ArrowUp") {
            event.preventDefault();

            if (reveal.mode === "auto" || reveal.dragging) return;

            const step = 20;

            reveal.keyboardTarget = clamp(
                reveal.keyboardTarget + (key === "ArrowDown" ? step : -step),
                0,
                reveal.maxPull
            );

            if (REDUCED_MOTION) {
                reveal.pull = reveal.keyboardTarget;
                reveal.velocity = 0;

                if (reveal.keyboardTarget >= reveal.threshold) {
                    triggerSnap();
                }
                return;
            }

            reveal.manualHold = 1.15;
            reveal.target = reveal.keyboardTarget;
            reveal.mode = "spring";

            if (reveal.keyboardTarget >= reveal.threshold) {
                triggerSnap();
            }
        }
    }

    /* Graceful heart fallback if reveal-photo.jpg has not been added yet */
    function setupRevealImageFallback() {
        const image = $(".reveal-card-back img");
        const back = $(".reveal-card-back");

        if (!image || !back) return;

        const markUnavailable = () => back.classList.add("image-unavailable");

        image.addEventListener("load", () =>
            back.classList.remove("image-unavailable")
        );
        image.addEventListener("error", markUnavailable);

        if (image.complete && image.naturalWidth === 0) {
            markUnavailable();
        }
    }

    function initializeRevealControls() {
        const handle = ELEMENTS.revealHandle;

        setupRevealImageFallback();

        if (!handle) {
            console.warn("[Main] Reveal handle not found.");
            return;
        }

        handle.addEventListener("pointerdown", onRevealPointerDown);
        handle.addEventListener("pointermove", onRevealPointerMove);
        handle.addEventListener("pointerup", endRevealDrag);
        handle.addEventListener("pointercancel", endRevealDrag);
        handle.addEventListener("lostpointercapture", endRevealDrag);
        handle.addEventListener("keydown", onRevealKeyDown);
        handle.addEventListener("dragstart", event => event.preventDefault());

        /* Keep the measured geometry in sync if the viewport changes */
        window.addEventListener("resize", () => {
            if (!reveal.active || reveal.revealed) return;

            const previousRest = reveal.threadRest;
            readRevealMetrics();

            if (previousRest !== reveal.threadRest) {
                reveal.target = clamp(reveal.target, 0, reveal.maxPull);
                reveal.keyboardTarget = clamp(
                    reveal.keyboardTarget,
                    0,
                    reveal.maxPull
                );
                reveal.pull = clamp(reveal.pull, 0, reveal.maxPull);
            }
        });
    }

    function enterRevealScene() {
        setButtonEnabled(ELEMENTS.revealButton, false);
        startReveal();
    }

    /* =====================================================
       16. SCENE 7 — FINAL MESSAGE
    ===================================================== */

    function enterFinalScene() {
        const content = ELEMENTS.finalContent;

        if (!content) return;

        content.classList.remove("playing");
        void content.offsetWidth;
        content.classList.add("playing");
    }

    /* =====================================================
       17. SCENE LIFECYCLE
    ===================================================== */

    function enterScene(index) {
        switch (index) {
            case CONFIG.scenes.welcome:
                enterWelcomeScene();
                break;

            case CONFIG.scenes.lantern:
                enterLanternScene();
                break;

            case CONFIG.scenes.fireworks:
                enterFireworksScene();
                break;

            case CONFIG.scenes.promises:
                enterPromiseScene();
                break;

            case CONFIG.scenes.gallery:
                enterGalleryScene();
                break;

            case CONFIG.scenes.champagne:
                enterChampagneScene();
                break;

            case CONFIG.scenes.reveal:
                enterRevealScene();
                break;

            case CONFIG.scenes.final:
                enterFinalScene();
                break;

            default:
                console.warn("[Main] Unknown scene:", index);
        }
    }

    function leaveScene(previousIndex) {
        clearTimers();
        stopSceneModules();

        switch (previousIndex) {
            case CONFIG.scenes.lantern:
                ELEMENTS.noteContent?.classList.remove("note-visible");
                break;

            case CONFIG.scenes.fireworks:
                hideRocketTap();
                break;

            case CONFIG.scenes.promises:
                ELEMENTS.promiseContent?.classList.remove("animate");
                break;

            case CONFIG.scenes.champagne:
                ELEMENTS.toastMessage?.classList.remove("visible");
                break;

            case CONFIG.scenes.final:
                ELEMENTS.finalContent?.classList.remove("playing");
                break;

            default:
                break;
        }
    }

    function handleSceneChange(event) {
        const detail = (event && event.detail) || {};
        const nextScene = Number(detail.to);
        const previousScene = Number.isInteger(Number(detail.from))
            ? Number(detail.from)
            : STATE.currentScene;

        if (
            !Number.isInteger(nextScene) ||
            nextScene < 0 ||
            nextScene > CONFIG.scenes.final
        ) {
            return;
        }

        leaveScene(previousScene);

        STATE.currentScene = nextScene;

        console.log(
            `[Main] Scene ${previousScene + 1} → ${nextScene + 1}`
        );

        enterScene(nextScene);
    }

    /* =====================================================
       18. BUTTON WIRING & MODULE EVENTS
    ===================================================== */

    function initializeNavigationButtons() {
        ELEMENTS.startButton?.addEventListener("click", () => {
            /* Unlock audio first so the opening swell can sound at once */
            soundCue("unlock");
            soundCue("uiStart");
            startMusic();
            navigateTo(CONFIG.scenes.lantern);
        });

        ELEMENTS.noteButton?.addEventListener("click", () => {
            soundCue("click");
            navigateTo(CONFIG.scenes.fireworks);
        });

        /* Just like the lantern: tap the rockets (or press Enter/Space)
           to light them one by one! */
        ELEMENTS.rocketStage?.addEventListener("click", event => {
            event.stopPropagation();
            lightNextRocket();
        });
        ELEMENTS.rocketStage?.addEventListener("keydown", event => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                lightNextRocket();
            }
        });

        ELEMENTS.fireworksButton?.addEventListener("click", () => {
            soundCue("click");
            navigateTo(CONFIG.scenes.promises);
        });

        ELEMENTS.promiseButton?.addEventListener("click", () => {
            soundCue("click");
            navigateTo(CONFIG.scenes.champagne);
        });

        ELEMENTS.toastButton?.addEventListener("click", () => {
            soundCue("click");
            navigateTo(CONFIG.scenes.reveal);
        });

        ELEMENTS.revealButton?.addEventListener("click", () => {
            if (!reveal.revealed) return;
            soundCue("click");
            navigateTo(CONFIG.scenes.gallery);
        });

        ELEMENTS.galleryButton?.addEventListener("click", () => {
            soundCue("click");
            navigateTo(CONFIG.scenes.final);
        });
    }

    function initializeModuleEvents() {
        window.addEventListener("newyear:lanterncomplete", () => {
            revealNote();
        });

        window.addEventListener("newyear:rocketready", event => {
            if (STATE.currentScene !== CONFIG.scenes.fireworks) return;
            showRocketTap(event.detail);
        });

        window.addEventListener("newyear:fireworkscomplete", () => {
            if (STATE.currentScene !== CONFIG.scenes.fireworks) return;
            hideRocketTap();
            console.log("[Main] Fireworks complete — advancing automatically.");
            schedule(() => {
                if (STATE.currentScene === CONFIG.scenes.fireworks) {
                    navigateTo(CONFIG.scenes.promises);
                }
            }, 900);
        });

        window.addEventListener("newyear:champagnecomplete", () => {
            if (STATE.currentScene !== CONFIG.scenes.champagne) return;
            setButtonEnabled(ELEMENTS.toastButton, true);
            console.log("[Main] Toast complete — continue unlocked.");
        });

        window.addEventListener("newyear:gallerycomplete", () => {
            if (STATE.currentScene !== CONFIG.scenes.gallery) return;
            setButtonEnabled(ELEMENTS.galleryButton, true);
            console.log("[Main] Gallery complete — continue unlocked.");
        });
    }

    /* =====================================================
       19. MODULE CHECK
    ===================================================== */

    function checkModules() {
        const modules = {
            SceneNavigator: window.SceneNavigator,
            LanternFX: window.LanternFX,
            ChampagneFX: window.ChampagneFX,
            Fireworks3D: window.Fireworks3D,
            MemoryGallery: window.MemoryGallery,
            Particles3D: window.Particles3D,
            SoundFX: window.SoundFX
        };

        Object.entries(modules).forEach(([name, module]) => {
            if (!module) console.warn(`[Main] ${name} is not available.`);
        });
    }

    /* =====================================================
       20. INITIALIZATION
    ===================================================== */

    function initialize() {
        if (STATE.initialized) return;

        if (!window.SceneNavigator) {
            console.error("[Main] SceneNavigator not found. Check script order.");
            return;
        }

        STATE.initialized = true;

        initializeButtonStates();
        initializeMusicControls();
        initializeNavigationButtons();
        initializeRevealControls();
        initializeModuleEvents();

        window.addEventListener("newyear:scenechange", handleSceneChange);

        checkModules();

        STATE.currentScene = window.SceneNavigator.getCurrentScene();

        /* Make sure nothing is half-running before the first scene starts */
        clearTimers();
        stopSceneModules();

        enterScene(STATE.currentScene);

        console.log("[Main] Experience initialized.");
    }

    /* =====================================================
       21. CLEANUP & PUBLIC API
    ===================================================== */

    function cleanup() {
        clearTimers();
        stopSceneModules();
        stopMusic();

        window.removeEventListener("newyear:scenechange", handleSceneChange);
        STATE.initialized = false;
    }

    window.NewYearExperience = Object.freeze({
        initialize,
        navigateTo,
        getCurrentScene() {
            return STATE.currentScene;
        },
        getState() {
            return {
                currentScene: STATE.currentScene,
                musicStarted: STATE.musicStarted,
                revealed: reveal.revealed
            };
        },
        cleanup
    });

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initialize, { once: true });
    } else {
        initialize();
    }
})();
