/* =========================================================
   NEW YEAR 2027 — MEMORY GALLERY (MemoryGallery)
   Mystery boxes → 3D flip → played-card row • Lightbox

   Flow:
     one sealed gift box appears on the card table at a time
     → tap it: the box flips in 3D to show the memory photo
     → the revealed card is played into the fan row on the right
     → the next box pops up … after the sixth card the collection
       glows and "newyear:gallerycomplete" unlocks Continue (main.js).

   Sounds come from SoundFX (js/sound-effects.js) at the exact
   moment each visual beat happens.

   main.js calls play() on entering scene 6 and stop() on leaving.
   Every timer is tracked and cleared, so nothing keeps running
   after the scene is left.
   ========================================================= */

(() => {
    "use strict";

    const CONFIG = {
        gallerySelector: "#memory-gallery",
        hintText: "Tap a card to deal it onto the table",

        // Replace these files with your own photos (keep the paths).
        memories: [
            {
                image: "assets/images/memory-6.jpg",
                caption: "Pretty in lavender",
                date: "That flower & smile",
                rank: "I",
                suit: "♥"
            },
            {
                image: "assets/images/memory-5.jpg",
                caption: "Pure sunshine energy",
                date: "Love that side braid",
                rank: "II",
                suit: "♥"
            },
            {
                image: "assets/images/memory-4.jpg",
                caption: "That hair-up look",
                date: "Bow earrings & smirk",
                rank: "III",
                suit: "♥"
            },
            {
                image: "assets/images/memory-3.jpg",
                caption: "White & gold dream",
                date: "So soft & graceful",
                rank: "IV",
                suit: "♥"
            },
            {
                image: "assets/images/memory-1.jpg",
                caption: "Pretty in pink",
                date: "Jhumkas & tiny bindi",
                rank: "V",
                suit: "♥"
            },
            {
                image: "assets/images/memory-2.jpg",
                caption: "Outshining the night",
                date: "Prettiest eyes ever",
                rank: "A",
                suit: "♥"
            }
        ],

        timings: {
            appearDelay: 180,   // first card pops onto the deck
            enterDelay: 50,     // hidden card → visible card
            flip: 720,          // matches .memory-box-inner transition
            flight: 500,        // card glides to its fanned spot on the table
            landGap: 410,       // after a card lands, before the next card
            completeHold: 440   // after the last card lands → center hero fan
        }
    };

    const gallery = document.querySelector(CONFIG.gallerySelector);

    function sound(name, ...args) {
        const fx = window.SoundFX;
        if (!fx || typeof fx[name] !== "function") return;
        try {
            fx[name](...args);
        } catch (error) {
            /* sound is a nicety — never let it break the gallery */
        }
    }

    if (!gallery) {
        console.warn("[Gallery] Gallery container not found.");

        window.MemoryGallery = Object.freeze({
            initialize() {},
            play() {},
            stop() {},
            open() {},
            close() {},
            isOpen() { return false; },
            getMemories() { return CONFIG.memories; },
            getState() {
                return {
                    playing: false, mode: "idle", index: 0,
                    collected: [], completed: false
                };
            }
        });
        return;
    }

    const reducedMotionQuery = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    );

    const TOTAL = CONFIG.memories.length;

    /* Symmetrical radial fan on the wooden table — outer cards arc left/right
       while the final Ace showstopper card rests on top in the center. */
    const FAN_LAYOUT = [
        { x: -1.16, y: 24,  rot: -26,  scale: 0.92, z: 1 },
        { x: -0.76, y: 9,   rot: -16,  scale: 0.94, z: 2 },
        { x: -0.37, y: 1,   rot: -6.5, scale: 0.97, z: 3 },
        { x:  0.37, y: 1,   rot:  6.5, scale: 0.97, z: 4 },
        { x:  0.76, y: 9,   rot:  16,  scale: 0.94, z: 5 },
        { x:  0.00, y: -10, rot: -1.2, scale: 1.06, z: 7 }
    ];

    let initialized = false;
    let deckEl = null;
    let collectionEl = null;
    let hintEl = null;
    let lightbox = null;
    let activeIndex = 0;
    let lastFocused = null;

    const timers = new Set();

    const state = {
        playing: false,
        mode: "idle", // idle | ready | flipping | collecting | landed | complete
        index: 0,
        collected: [],
        completed: false
    };

    /* -------------------------------------
       TIMER MANAGEMENT
    ------------------------------------- */

    function addTimer(callback, delay) {
        const id = window.setTimeout(() => {
            timers.delete(id);
            if (!state.playing) return;
            callback();
        }, delay);

        timers.add(id);
        return id;
    }

    function clearTimers() {
        timers.forEach(id => window.clearTimeout(id));
        timers.clear();
    }

    /* -------------------------------------
       DOM BUILDERS
    ------------------------------------- */

    function buildPhotoFrame(memory) {
        const frame = document.createElement("span");
        frame.className = "memory-photo-frame";

        const image = document.createElement("img");

        image.src = memory.image;
        image.alt = memory.caption;
        image.loading = "eager";
        image.decoding = "async";
        image.draggable = false;

        image.addEventListener("error", () => {
            frame.classList.add("image-unavailable");
            image.alt = "Memory photo not available";
        });

        image.addEventListener("load", () => {
            frame.classList.remove("image-unavailable");
        });

        frame.appendChild(image);
        return frame;
    }

    function buildCaption(memory) {
        const caption = document.createElement("span");
        caption.className = "memory-caption";
        caption.textContent = memory.caption;

        const date = document.createElement("span");
        date.className = "memory-date";
        date.textContent = memory.date;

        return { caption, date };
    }

    function buildCornerIndex(memory, positionClass) {
        const corner = document.createElement("span");
        corner.className = `card-corner ${positionClass}`;
        corner.setAttribute("aria-hidden", "true");

        const rank = document.createElement("span");
        rank.className = "card-rank";
        rank.textContent = memory.rank || "";

        const suit = document.createElement("span");
        suit.className = "card-suit";
        suit.textContent = memory.suit || "♥";

        corner.append(rank, suit);
        return corner;
    }

    function buildCardOrnament(memory) {
        const filigree = document.createElement("span");
        filigree.className = "card-filigree";
        filigree.setAttribute("aria-hidden", "true");
        return [
            filigree,
            buildCornerIndex(memory, "card-corner-tl"),
            buildCornerIndex(memory, "card-corner-br")
        ];
    }

    /* The single sealed keepsake card currently on the deck */
    function createBox(index) {
        const memory = CONFIG.memories[index];

        const box = document.createElement("button");
        box.type = "button";
        box.className = "memory-box";
        box.dataset.memoryIndex = String(index);
        box.setAttribute(
            "aria-label",
            "Open keepsake card"
        );

        const inner = document.createElement("span");
        inner.className = "memory-box-inner";

        /* Front face — ornate vintage playing-card back */
        const front = document.createElement("span");
        front.className = "memory-box-face memory-box-front";

        const frontFrame = document.createElement("span");
        frontFrame.className = "card-back-frame";
        frontFrame.setAttribute("aria-hidden", "true");

        const seal = document.createElement("span");
        seal.className = "memory-box-seal";
        seal.setAttribute("aria-hidden", "true");
        seal.textContent = "♥";

        const rankTag = document.createElement("span");
        rankTag.className = "memory-box-number";
        rankTag.textContent = `${memory.rank || index + 1} of 6`;

        const tap = document.createElement("span");
        tap.className = "memory-box-tap";
        tap.textContent = "Tap to flip";

        front.append(frontFrame, seal, rankTag, tap);

        /* Back face — revealed vintage keepsake card */
        const back = document.createElement("span");
        back.className = "memory-box-face memory-box-back";
        if (memory.rank === "A") back.classList.add("is-hero-card");

        const { caption, date } = buildCaption(memory);
        back.append(
            ...buildCardOrnament(memory),
            buildPhotoFrame(memory),
            caption,
            date
        );

        inner.append(front, back);
        box.appendChild(inner);

        box.addEventListener("click", () => handleBoxClick(box, index));

        return box;
    }

    /* A played card fanned realistically on the wooden table */
    function createCollectedCard(index) {
        const memory = CONFIG.memories[index];
        const pose = FAN_LAYOUT[index % FAN_LAYOUT.length];

        const card = document.createElement("button");
        card.type = "button";
        card.className = "collected-card";
        if (memory.rank === "A") card.classList.add("is-hero-card");
        card.dataset.memoryIndex = String(index);
        card.setAttribute(
            "aria-label",
            `View card ${index + 1}: ${memory.caption}`
        );

        card.style.setProperty("--fan-x", String(pose.x));
        card.style.setProperty("--fan-y", `${pose.y}px`);
        card.style.setProperty("--rot", `${pose.rot}deg`);
        card.style.setProperty("--scale", String(pose.scale));
        card.style.setProperty("--z", String(pose.z));

        const { caption, date } = buildCaption(memory);
        card.append(
            ...buildCardOrnament(memory),
            buildPhotoFrame(memory),
            caption,
            date
        );

        card.addEventListener("click", () => {
            sound("click");
            openLightbox(index);
        });

        return card;
    }

    /* -------------------------------------
       BUILD GALLERY SHELL
    ------------------------------------- */

    function buildGallery() {
        gallery.textContent = "";

        const tableMotes = document.createElement("span");
        tableMotes.className = "table-dust-motes";
        tableMotes.setAttribute("aria-hidden", "true");

        deckEl = document.createElement("div");
        deckEl.className = "memory-deck";

        collectionEl = document.createElement("div");
        collectionEl.className = "memory-collection";

        hintEl = document.createElement("p");
        hintEl.className = "memory-hint";
        hintEl.textContent = CONFIG.hintText;

        collectionEl.appendChild(hintEl);
        gallery.append(tableMotes, deckEl, collectionEl);

        console.log(
            `[Gallery] Rustic card table ready for ${TOTAL} cards.`
        );
    }

    /* -------------------------------------
       CARD FLOW
    ------------------------------------- */

    function showBox(index, instant) {
        if (!state.playing || index < 0 || index >= TOTAL) return;

        const box = createBox(index);

        deckEl.textContent = "";
        deckEl.appendChild(box);
        deckEl.classList.add("is-bobbing");

        state.index = index;
        state.mode = "ready";

        sound("cardAppear", index);

        if (instant) {
            box.classList.add("is-in");
            return;
        }

        addTimer(() => {
            if (box.isConnected) box.classList.add("is-in");
        }, CONFIG.timings.enterDelay);
    }

    function handleBoxClick(box, index) {
        if (!state.playing) return;
        if (state.mode !== "ready" || state.index !== index) return;
        if (!box.isConnected) return;

        box.disabled = true;
        box.classList.add("is-flipped");
        sound("cardFlip");

        if (reducedMotionQuery.matches) {
            collectInstantly(index);
            return;
        }

        state.mode = "flipping";
        addTimer(() => flyToRow(box, index), CONFIG.timings.flip);
    }

    /* Reduced motion: the box is already turned over — the card simply
       joins the row at once and the next box appears. */
    function collectInstantly(index) {
        deckEl.textContent = "";
        deckEl.classList.remove("is-bobbing");

        const card = createCollectedCard(index);
        card.classList.add("is-landing");
        collectionEl.appendChild(card);
        collectionEl.classList.add("has-cards");

        state.collected.push(index);
        sound("cardCollect", index);

        if (state.collected.length >= TOTAL) {
            completeGallery();
        } else {
            showBox(index + 1, true);
        }
    }

    /* The flipped box glides across the table into its empty slot in the
       collection row (a hidden placeholder card marks the exact spot). */
    function flyToRow(box, index) {
        if (!state.playing || state.index !== index) return;

        state.mode = "collecting";
        deckEl.classList.remove("is-bobbing");

        const card = createCollectedCard(index);
        card.classList.add("is-waiting");
        collectionEl.appendChild(card);
        collectionEl.classList.add("has-cards");

        const boxRect = box.getBoundingClientRect();
        const colRect = collectionEl.getBoundingClientRect();
        const cardRect = card.getBoundingClientRect();
        const pose = FAN_LAYOUT[index % FAN_LAYOUT.length];
        const targetW = (card.offsetWidth || boxRect.width) * pose.scale;
        const targetCx = cardRect.width
            ? cardRect.left + cardRect.width / 2
            : colRect.left + colRect.width / 2;
        const targetCy = cardRect.height
            ? cardRect.top + cardRect.height / 2
            : colRect.top + colRect.height / 2;

        const dx = targetCx - (boxRect.left + boxRect.width / 2);
        const dy = targetCy - (boxRect.top + boxRect.height / 2);
        const scale = targetW / boxRect.width;

        box.classList.add("is-collecting");
        void box.offsetWidth;
        box.style.transform =
            `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) ` +
            `rotate(${pose.rot}deg) scale(${scale.toFixed(3)})`;

        addTimer(() => landCard(card, index), CONFIG.timings.flight);
    }

    function landCard(card, index) {
        if (!state.playing || state.index !== index) return;

        state.mode = "landed";
        deckEl.textContent = "";
        deckEl.classList.remove("is-bobbing");

        card.classList.remove("is-waiting");
        card.classList.add("is-landing");

        state.collected.push(index);
        sound("cardCollect", index);

        if (state.collected.length >= TOTAL) {
            addTimer(completeGallery, CONFIG.timings.completeHold);
        } else {
            addTimer(() => showBox(index + 1, false), CONFIG.timings.landGap);
        }
    }

    function completeGallery() {
        if (state.completed) return;

        state.mode = "complete";
        state.completed = true;

        gallery.classList.add("is-complete");
        collectionEl.classList.add("is-complete");

        sound("galleryComplete");

        console.log("[Gallery] All memories collected.");

        window.dispatchEvent(new CustomEvent("newyear:gallerycomplete"));
    }

    /* -------------------------------------
       LIGHTBOX
    ------------------------------------- */

    function createLightbox() {
        const overlay = document.createElement("div");

        overlay.className = "memory-lightbox";
        overlay.setAttribute("role", "dialog");
        overlay.setAttribute("aria-modal", "true");
        overlay.setAttribute("aria-label", "Memory preview");
        overlay.setAttribute("aria-hidden", "true");

        overlay.innerHTML = `
            <button
                class="lightbox-close"
                type="button"
                aria-label="Close memory preview"
            >×</button>

            <button
                class="lightbox-arrow lightbox-previous"
                type="button"
                aria-label="Previous memory"
            >‹</button>

            <div class="lightbox-content">
                <div class="lightbox-photo">
                    <img class="lightbox-image" alt="">
                    <span class="lightbox-fallback" aria-hidden="true">♡</span>
                </div>
                <p class="lightbox-caption"></p>
                <span class="lightbox-date"></span>
            </div>

            <button
                class="lightbox-arrow lightbox-next"
                type="button"
                aria-label="Next memory"
            >›</button>
        `;

        document.body.appendChild(overlay);

        overlay.querySelector(".lightbox-close")
            .addEventListener("click", () => closeLightbox());

        overlay.querySelector(".lightbox-previous")
            .addEventListener("click", showPrevious);

        overlay.querySelector(".lightbox-next")
            .addEventListener("click", showNext);

        overlay.addEventListener("click", event => {
            if (event.target === overlay) {
                closeLightbox();
            }
        });

        const image = overlay.querySelector(".lightbox-image");
        const photo = overlay.querySelector(".lightbox-photo");

        image.addEventListener("error", () => {
            image.classList.add("image-unavailable");
            photo?.classList.add("image-unavailable");
            image.alt = "Memory photo not available";
        });

        image.addEventListener("load", () => {
            image.classList.remove("image-unavailable");
            photo?.classList.remove("image-unavailable");
        });

        return overlay;
    }

    function updateLightbox() {
        if (!lightbox) return;

        const memory = CONFIG.memories[activeIndex];
        if (!memory) return;

        const image = lightbox.querySelector(".lightbox-image");
        const photo = lightbox.querySelector(".lightbox-photo");
        const caption = lightbox.querySelector(".lightbox-caption");
        const date = lightbox.querySelector(".lightbox-date");

        image.classList.remove("image-unavailable");
        photo?.classList.remove("image-unavailable");
        image.alt = memory.caption;
        image.src = memory.image;

        caption.textContent = memory.caption;
        date.textContent = memory.date;

        const previousButton = lightbox.querySelector(".lightbox-previous");
        const nextButton = lightbox.querySelector(".lightbox-next");

        previousButton.disabled = TOTAL <= 1;
        nextButton.disabled = TOTAL <= 1;
    }

    function isLightboxOpen() {
        return Boolean(lightbox && lightbox.classList.contains("open"));
    }

    function openLightbox(index) {
        if (!CONFIG.memories.length) return;

        const numericIndex = Number(index);
        if (!Number.isFinite(numericIndex)) return;

        activeIndex = ((numericIndex % TOTAL) + TOTAL) % TOTAL;

        if (!lightbox) {
            lightbox = createLightbox();
        }

        lastFocused = document.activeElement;

        updateLightbox();

        lightbox.classList.add("open");
        lightbox.setAttribute("aria-hidden", "false");
        document.body.classList.add("lightbox-open");

        const closeButton = lightbox.querySelector(".lightbox-close");
        if (closeButton) {
            closeButton.focus({ preventScroll: true });
        }
    }

    function closeLightbox(options) {
        if (!lightbox) return;

        const shouldRestoreFocus = !options || options.restoreFocus !== false;
        const wasOpen = lightbox.classList.contains("open");

        lightbox.classList.remove("open");
        lightbox.setAttribute("aria-hidden", "true");
        document.body.classList.remove("lightbox-open");

        const target = lastFocused;
        lastFocused = null;

        if (
            shouldRestoreFocus &&
            wasOpen &&
            target &&
            typeof target.focus === "function" &&
            document.contains(target)
        ) {
            target.focus({ preventScroll: true });
        }
    }

    function showPrevious() {
        if (!TOTAL) return;
        activeIndex = (activeIndex - 1 + TOTAL) % TOTAL;
        updateLightbox();
    }

    function showNext() {
        if (!TOTAL) return;
        activeIndex = (activeIndex + 1) % TOTAL;
        updateLightbox();
    }

    /* -------------------------------------
       KEYBOARD CONTROLS
    ------------------------------------- */

    function handleKeyboard(event) {
        if (!isLightboxOpen()) return;

        if (event.key === "Escape") {
            event.preventDefault();
            closeLightbox();
            return;
        }

        if (event.key === "ArrowLeft") {
            event.preventDefault();
            showPrevious();
            return;
        }

        if (event.key === "ArrowRight") {
            event.preventDefault();
            showNext();
            return;
        }

        if (event.key === "Tab") {
            const focusable = Array.from(
                lightbox.querySelectorAll("button:not(:disabled)")
            );
            if (!focusable.length) return;

            const first = focusable[0];
            const last = focusable[focusable.length - 1];

            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        }
    }

    /* -------------------------------------
       RESET / PLAY / STOP
    ------------------------------------- */

    function resetTable() {
        clearTimers();
        closeLightbox({ restoreFocus: false });

        state.mode = "idle";
        state.index = 0;
        state.collected = [];
        state.completed = false;

        gallery.classList.remove("is-complete");

        if (deckEl) {
            deckEl.textContent = "";
            deckEl.classList.remove("is-bobbing");
        }

        if (collectionEl) {
            collectionEl
                .querySelectorAll(".collected-card")
                .forEach(card => card.remove());
            collectionEl.classList.remove("has-cards", "is-complete");
        }
    }

    function play() {
        initializeGallery();

        state.playing = true;
        resetTable();

        if (!TOTAL) {
            completeGallery();
            return;
        }

        if (reducedMotionQuery.matches) {
            showBox(0, true);
            return;
        }

        addTimer(() => showBox(0, false), CONFIG.timings.appearDelay);
    }

    function stop() {
        state.playing = false;
        resetTable();
    }

    /* -------------------------------------
       INITIALIZE
    ------------------------------------- */

    function initializeGallery() {
        if (initialized) return;

        initialized = true;

        buildGallery();

        console.log("[Gallery] Memory gallery initialized.");
    }

    document.addEventListener("keydown", handleKeyboard);

    window.MemoryGallery = Object.freeze({
        initialize: initializeGallery,
        play,
        stop,
        open: openLightbox,
        close: closeLightbox,
        isOpen: isLightboxOpen,
        getMemories() {
            return CONFIG.memories;
        },
        getState() {
            return {
                playing: state.playing,
                mode: state.mode,
                index: state.index,
                collected: state.collected.slice(),
                completed: state.completed
            };
        }
    });

    /* Quietly preload & decode all ending photos while the visitor is
       enjoying the earlier scenes so Scenes 6 & 7 open instantaneously. */
    const preloadedImages = [];
    function preloadAllPhotos() {
        const urls = [
            "assets/images/reveal-photo.jpg",
            "assets/images/wood-table.jpg",
            ...CONFIG.memories.map(m => m.image)
        ];
        const unique = Array.from(new Set(urls));
        unique.forEach(src => {
            const img = new Image();
            img.decoding = "async";
            img.src = src;
            if (typeof img.decode === "function") {
                img.decode().catch(() => {});
            }
            preloadedImages.push(img);
        });
    }

    initializeGallery();
    if ("requestIdleCallback" in window) {
        window.requestIdleCallback(preloadAllPhotos, { timeout: 1500 });
    } else {
        window.setTimeout(preloadAllPhotos, 350);
    }
})();
