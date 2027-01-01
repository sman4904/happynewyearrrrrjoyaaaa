
/* =========================================
   NEW YEAR 2027 — PARTICLE SYSTEM
   Dreamy Drifting Starfield • Twinkling 4-Point
   Stars • Shooting Stars • Lantern Atmosphere
========================================= */

(() => {
    "use strict";

    const CONFIG = {
        /* Multi-layer drifting star sky for the dreamy theme */
        starCount: 190,
        dustCount: 72,
        sparkleCount: 28,
        shootingStarMax: 2,
        lanternParticleCount: 52,

        starOpacity: 0.95,
        dustOpacity: 0.88,

        /* Dedicated full-scene backdrops (lanterns, fireworks, restaurant) */
        lanternSceneIndex: 1,
        specialScenes: new Set([1, 2, 4])
    };

    const starContainer = document.getElementById("stars-container");
    const particleContainer = document.getElementById("particles-container");
    const goldenContainer = document.getElementById("golden-particles");

    if (!starContainer || !particleContainer || !goldenContainer) {
        console.warn("[Particles] Required containers are missing.");
        return;
    }

    const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let currentScene = 0;
    let animationFrame = null;
    let lastTime = 0;
    let nextShootAt = 0;

    const stars = [];
    const dust = [];
    const sparkles = [];
    const shootingStars = [];
    const lanternParticles = [];

    /* -------------------------------------
       CANVAS SETUP
    ------------------------------------- */

    function createCanvas(container, className) {
        const canvas = document.createElement("canvas");

        canvas.className = className;
        canvas.setAttribute("aria-hidden", "true");

        Object.assign(canvas.style, {
            position: "absolute",
            inset: "0",
            width: "100%",
            height: "100%",
            pointerEvents: "none"
        });

        container.appendChild(canvas);

        const context = canvas.getContext("2d");

        return { canvas, context };
    }

    const starLayer = createCanvas(
        starContainer,
        "particle-canvas star-canvas"
    );

    const dustLayer = createCanvas(
        particleContainer,
        "particle-canvas dust-canvas"
    );

    const lanternLayer = createCanvas(
        goldenContainer,
        "particle-canvas lantern-canvas"
    );

    /* -------------------------------------
       PRE-RENDERED GLOW & STAR SPRITES
    ------------------------------------- */

    function makeGlowSprite(inner, mid, outer, size = 48) {
        const c = document.createElement("canvas");
        c.width = size;
        c.height = size;
        const g = c.getContext("2d");
        const half = size / 2;
        const grad = g.createRadialGradient(half, half, 0, half, half, half);
        grad.addColorStop(0, inner);
        grad.addColorStop(0.28, mid);
        grad.addColorStop(0.65, outer);
        grad.addColorStop(1, "rgba(0, 0, 0, 0)");
        g.fillStyle = grad;
        g.fillRect(0, 0, size, size);
        return c;
    }

    function makeFourPointStarSprite(rgb, size = 64) {
        const c = document.createElement("canvas");
        c.width = size;
        c.height = size;
        const g = c.getContext("2d");
        const half = size / 2;

        /* Soft radial core halo */
        const grad = g.createRadialGradient(half, half, 0, half, half, half * 0.65);
        grad.addColorStop(0, "rgba(255, 255, 255, 1)");
        grad.addColorStop(0.22, `rgba(${rgb}, 0.72)`);
        grad.addColorStop(0.6, `rgba(${rgb}, 0.14)`);
        grad.addColorStop(1, `rgba(${rgb}, 0)`);
        g.fillStyle = grad;
        g.fillRect(0, 0, size, size);

        /* Crisp curved four-point celestial diamond flare */
        g.save();
        g.translate(half, half);
        g.beginPath();
        const outer = half * 0.92;
        const waist = half * 0.11;
        for (let i = 0; i < 4; i++) {
            const a = (i * Math.PI) / 2;
            const nextA = a + Math.PI / 4;
            const px = Math.cos(a) * outer;
            const py = Math.sin(a) * outer;
            const cx = Math.cos(nextA) * waist;
            const cy = Math.sin(nextA) * waist;
            if (i === 0) g.moveTo(px, py);
            g.quadraticCurveTo(cx, cy, Math.cos(a + Math.PI / 2) * outer, Math.sin(a + Math.PI / 2) * outer);
        }
        g.closePath();

        const starGrad = g.createRadialGradient(0, 0, 0, 0, 0, outer);
        starGrad.addColorStop(0, "rgba(255, 255, 255, 1)");
        starGrad.addColorStop(0.35, `rgba(${rgb}, 0.9)`);
        starGrad.addColorStop(1, `rgba(${rgb}, 0)`);
        g.fillStyle = starGrad;
        g.fill();
        g.restore();

        return c;
    }

    const moteSprite = makeGlowSprite(
        "rgba(255, 246, 210, 1)",
        "rgba(255, 208, 118, 0.72)",
        "rgba(255, 180, 78, 0.2)"
    );

    const STAR_SPRITES = [
        makeFourPointStarSprite("255, 248, 232"),
        makeFourPointStarSprite("255, 224, 172"),
        makeFourPointStarSprite("238, 204, 255"),
        makeFourPointStarSprite("196, 220, 255"),
        makeFourPointStarSprite("255, 204, 228")
    ];

    /* -------------------------------------
       RANDOM HELPERS
    ------------------------------------- */

    const random = (min, max) =>
        Math.random() * (max - min) + min;

    /* Dreamy pearl, champagne, blush rose, soft lavender & starlight blue */
    const STAR_TINTS = [
        "255, 252, 246",
        "255, 232, 188",
        "236, 208, 255",
        "255, 210, 232",
        "204, 224, 255"
    ];
    const DUST_TINTS = [
        "255, 224, 176",
        "255, 206, 228",
        "228, 204, 255",
        "206, 224, 255"
    ];

    function createStar() {
        const depth = random(0.25, 1.0); // parallax depth layer
        return {
            x: random(0, width),
            y: random(0, height),
            depth,
            radius: 0.45 + depth * random(0.75, 1.65),
            opacity: 0.28 + depth * random(0.35, 0.65),
            tint: STAR_TINTS[(Math.random() * STAR_TINTS.length) | 0],
            /* Gentle star-sky drift (gliding smoothly across & slightly up) */
            vx: (0.06 + depth * 0.28) * random(0.75, 1.25),
            vy: -(0.04 + depth * 0.16) * random(0.6, 1.25),
            phase: random(0, Math.PI * 2),
            twinkleSpeed: random(0.0008, 0.0028),
            cross: depth > 0.84 && Math.random() < 0.32,
            spriteIdx: (Math.random() * STAR_SPRITES.length) | 0
        };
    }

    function createDust() {
        const depth = random(0.35, 1.0);
        return {
            x: random(0, width),
            y: random(0, height),
            radius: 0.8 + depth * random(0.7, 1.85),
            opacity: random(0.3, 0.82),
            tint: DUST_TINTS[(Math.random() * DUST_TINTS.length) | 0],
            /* Drifting softly like celestial stardust on a breeze */
            speedX: random(0.08, 0.34) * depth,
            speedY: random(-0.28, -0.06) * depth,
            phase: random(0, Math.PI * 2),
            wobble: random(0.25, 0.95)
        };
    }

    function createSparkleStar() {
        const depth = random(0.45, 1.0);
        return {
            x: random(0, width),
            y: random(0, height),
            size: random(10, 26) * (0.65 + depth * 0.55),
            depth,
            speedX: (0.14 + depth * 0.38) * random(0.8, 1.25),
            speedY: -(0.06 + depth * 0.22) * random(0.7, 1.3),
            rotation: random(0, Math.PI * 2),
            rotSpeed: random(-0.0004, 0.0004),
            phase: random(0, Math.PI * 2),
            pulseSpeed: random(0.001, 0.0026),
            opacity: random(0.38, 0.92),
            spriteIdx: (Math.random() * STAR_SPRITES.length) | 0
        };
    }

    function spawnShootingStar() {
        const fromTop = Math.random() < 0.65;
        const angle = random(0.36, 0.62); // gentle downward-right diagonal
        const speed = random(5.2, 8.8);
        return {
            x: fromTop ? random(width * 0.04, width * 0.8) : random(-40, width * 0.22),
            y: fromTop ? random(-30, height * 0.28) : random(height * 0.05, height * 0.42),
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            length: random(90, 175),
            life: 0,
            maxLife: random(48, 86), // frames (~0.8–1.4s)
            thickness: random(1.1, 2.0),
            tint: STAR_TINTS[(Math.random() * STAR_TINTS.length) | 0],
            spriteIdx: (Math.random() * STAR_SPRITES.length) | 0
        };
    }

    function createLanternParticle() {
        return {
            x: random(0, width),
            y: random(0, height),
            radius: random(1.1, 3.1),
            opacity: random(0.4, 1),
            tint: Math.random() < 0.3 ? "255, 238, 196" : "255, 211, 126",
            speedX: random(-0.35, 0.35),
            speedY: random(-0.7, -0.15),
            phase: random(0, Math.PI * 2),
            wobble: random(0.4, 1.4)
        };
    }

    function isSpecialScene() {
        return CONFIG.specialScenes.has(currentScene);
    }

    /* -------------------------------------
       INITIALIZE PARTICLES
    ------------------------------------- */

    function initializeParticles() {
        stars.length = 0;
        dust.length = 0;
        sparkles.length = 0;
        shootingStars.length = 0;
        lanternParticles.length = 0;

        for (let i = 0; i < CONFIG.starCount; i++) {
            stars.push(createStar());
        }

        for (let i = 0; i < CONFIG.dustCount; i++) {
            dust.push(createDust());
        }

        for (let i = 0; i < CONFIG.sparkleCount; i++) {
            sparkles.push(createSparkleStar());
        }

        for (let i = 0; i < CONFIG.lanternParticleCount; i++) {
            lanternParticles.push(createLanternParticle());
        }
    }

    /* -------------------------------------
       RESIZE
    ------------------------------------- */

    function resizeCanvas(layer) {
        const { canvas, context } = layer;

        const pixelRatio = Math.min(
            window.devicePixelRatio || 1,
            1.5
        );

        canvas.width = width * pixelRatio;
        canvas.height = height * pixelRatio;

        context.setTransform(
            pixelRatio,
            0,
            0,
            pixelRatio,
            0,
            0
        );
    }

    function handleResize() {
        width = window.innerWidth;
        height = window.innerHeight;

        resizeCanvas(starLayer);
        resizeCanvas(dustLayer);
        resizeCanvas(lanternLayer);

        initializeParticles();
        renderStaticFrame();
    }

    /* -------------------------------------
       DRIFTING STAR BACKGROUND
    ------------------------------------- */

    function drawStars(time, delta) {
        const ctx = starLayer.context;
        const moving = !reducedMotion && !isSpecialScene();

        ctx.clearRect(0, 0, width, height);

        stars.forEach(star => {
            if (moving) {
                star.x += star.vx * delta;
                star.y += star.vy * delta;

                if (star.x > width + 12) {
                    star.x = -12;
                    star.y = random(0, height);
                }
                if (star.y < -12) {
                    star.y = height + 12;
                    star.x = random(0, width);
                }
            }

            const twinkle = reducedMotion
                ? 1
                : Math.sin(time * star.twinkleSpeed + star.phase);

            const opacity = star.opacity * (0.58 + twinkle * 0.42);

            if (star.cross && !isSpecialScene()) {
                const s = star.radius * (6.2 + twinkle * 2.2);
                ctx.globalAlpha = opacity * 0.85;
                ctx.drawImage(
                    STAR_SPRITES[star.spriteIdx],
                    star.x - s / 2,
                    star.y - s / 2,
                    s,
                    s
                );
                ctx.globalAlpha = 1;
                return;
            }

            ctx.beginPath();
            ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(${star.tint},${opacity * CONFIG.starOpacity})`;
            ctx.fill();

            /* Soft celestial halo */
            if (star.radius > 1.05) {
                ctx.beginPath();
                ctx.arc(star.x, star.y, star.radius * 3.1, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(${star.tint},${opacity * 0.14})`;
                ctx.fill();
            }
        });
    }

    /* -------------------------------------
       DRIFTING STARDUST + 4-POINT SPARKLES +
       SHOOTING STARS (non-special scenes)
    ------------------------------------- */

    function drawDust(time, delta) {
        const ctx = dustLayer.context;
        ctx.clearRect(0, 0, width, height);

        /* Soft stardust motes */
        dust.forEach(particle => {
            if (!reducedMotion) {
                particle.x += particle.speedX * delta;
                particle.y += particle.speedY * delta;

                particle.x +=
                    Math.sin(time * 0.0007 + particle.phase) *
                    particle.wobble * 0.14;

                if (particle.y < -12) {
                    particle.y = height + 12;
                    particle.x = random(0, width);
                }
                if (particle.x < -12) particle.x = width + 12;
                if (particle.x > width + 12) particle.x = -12;
            }

            const shimmer = 0.7 +
                Math.sin(time * 0.0012 + particle.phase) * 0.3;

            ctx.beginPath();
            ctx.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
            ctx.fillStyle =
                `rgba(${particle.tint},${particle.opacity * shimmer * CONFIG.dustOpacity})`;
            ctx.fill();

            if (particle.radius > 1.55) {
                ctx.beginPath();
                ctx.arc(particle.x, particle.y, particle.radius * 3, 0, Math.PI * 2);
                ctx.fillStyle =
                    `rgba(${particle.tint},${particle.opacity * shimmer * 0.13})`;
                ctx.fill();
            }
        });

        /* Rich drifting star-sparkle & shooting star layer ONLY on non-special scenes */
        if (isSpecialScene()) {
            shootingStars.length = 0;
            return;
        }

        /* 4-point twinkling drifting stars */
        sparkles.forEach(sp => {
            if (!reducedMotion) {
                sp.x += sp.speedX * delta;
                sp.y += sp.speedY * delta;
                sp.rotation += sp.rotSpeed * delta * 16.67;

                if (sp.x > width + 32) {
                    sp.x = -32;
                    sp.y = random(0, height);
                }
                if (sp.y < -32) {
                    sp.y = height + 32;
                    sp.x = random(0, width);
                }
            }

            const pulse = reducedMotion
                ? 0.85
                : Math.max(0.08, 0.5 + 0.5 * Math.sin(time * sp.pulseSpeed + sp.phase));
            const alpha = sp.opacity * pulse * pulse;
            const s = sp.size * (0.72 + pulse * 0.42);

            ctx.save();
            ctx.translate(sp.x, sp.y);
            ctx.rotate(sp.rotation);
            ctx.globalAlpha = alpha;
            ctx.drawImage(STAR_SPRITES[sp.spriteIdx], -s / 2, -s / 2, s, s);
            ctx.restore();
        });

        /* Occasional dreamy shooting stars */
        if (reducedMotion) return;

        if (time > nextShootAt && shootingStars.length < CONFIG.shootingStarMax) {
            shootingStars.push(spawnShootingStar());
            nextShootAt = time + random(2400, 5600);
        }

        for (let i = shootingStars.length - 1; i >= 0; i--) {
            const st = shootingStars[i];
            st.x += st.vx * delta;
            st.y += st.vy * delta;
            st.life += delta;

            const t = st.life / st.maxLife;
            if (t >= 1 || st.x > width + 220 || st.y > height + 220) {
                shootingStars.splice(i, 1);
                continue;
            }

            const env = Math.sin(Math.min(1, t) * Math.PI);
            const speed = Math.hypot(st.vx, st.vy) || 1;
            const dx = (st.vx / speed) * st.length;
            const dy = (st.vy / speed) * st.length;

            /* Soft glowing tail */
            const tailGrad = ctx.createLinearGradient(
                st.x,
                st.y,
                st.x - dx,
                st.y - dy
            );
            tailGrad.addColorStop(0, `rgba(255, 255, 255, ${0.92 * env})`);
            tailGrad.addColorStop(0.22, `rgba(${st.tint}, ${0.58 * env})`);
            tailGrad.addColorStop(1, `rgba(${st.tint}, 0)`);

            ctx.save();
            ctx.lineCap = "round";
            ctx.lineWidth = st.thickness;
            ctx.strokeStyle = tailGrad;
            ctx.beginPath();
            ctx.moveTo(st.x, st.y);
            ctx.lineTo(st.x - dx, st.y - dy);
            ctx.stroke();

            /* Sparkling head flare */
            const headSize = 18 + env * 12;
            ctx.globalAlpha = env * 0.95;
            ctx.drawImage(
                STAR_SPRITES[st.spriteIdx],
                st.x - headSize / 2,
                st.y - headSize / 2,
                headSize,
                headSize
            );
            ctx.restore();
        }
    }

    /* -------------------------------------
       LANTERN ATMOSPHERE
    ------------------------------------- */

    let cachedLantern = null;
    let lastLanternRead = -1000;

    function getLanternPosition(time) {
        if (cachedLantern && time - lastLanternRead < 120) {
            return cachedLantern;
        }
        lastLanternRead = time;

        const lantern = document.getElementById("main-lantern");

        if (!lantern) {
            cachedLantern = {
                x: width / 2,
                y: height * 0.43,
                radius: Math.min(width, height) * 0.23
            };
            return cachedLantern;
        }

        const rect = lantern.getBoundingClientRect();

        cachedLantern = {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2,
            radius: Math.max(rect.width, rect.height) * 1.15
        };
        return cachedLantern;
    }

    function drawLanternParticles(time, delta) {
        const ctx = lanternLayer.context;

        ctx.clearRect(0, 0, width, height);

        if (currentScene !== CONFIG.lanternSceneIndex) {
            return;
        }

        const lantern = getLanternPosition(time);

        /* Soft golden glow around the lantern */
        const glow = ctx.createRadialGradient(
            lantern.x,
            lantern.y,
            2,
            lantern.x,
            lantern.y,
            lantern.radius
        );

        glow.addColorStop(0, "rgba(255,208,114,0.26)");
        glow.addColorStop(0.42, "rgba(255,176,78,0.12)");
        glow.addColorStop(1, "rgba(255,173,68,0)");

        ctx.fillStyle = glow;
        ctx.fillRect(
            lantern.x - lantern.radius,
            lantern.y - lantern.radius,
            lantern.radius * 2,
            lantern.radius * 2
        );

        /* Hot inner heart right around the paper shell */
        const inner = ctx.createRadialGradient(
            lantern.x,
            lantern.y,
            1,
            lantern.x,
            lantern.y,
            lantern.radius * 0.55
        );
        inner.addColorStop(0, "rgba(255,238,192,0.3)");
        inner.addColorStop(0.55, "rgba(255,206,116,0.12)");
        inner.addColorStop(1, "rgba(255,190,90,0)");

        ctx.fillStyle = inner;
        ctx.fillRect(
            lantern.x - lantern.radius * 0.55,
            lantern.y - lantern.radius * 0.55,
            lantern.radius * 1.1,
            lantern.radius * 1.1
        );

        lanternParticles.forEach(particle => {
            if (!reducedMotion) {
                particle.x += particle.speedX * delta;
                particle.y += particle.speedY * delta;

                particle.x +=
                    Math.sin(time * 0.001 + particle.phase) *
                    particle.wobble * 0.2;

                if (
                    particle.y < lantern.y - lantern.radius ||
                    particle.y < -10
                ) {
                    particle.x = lantern.x + random(
                        -lantern.radius * 0.7,
                        lantern.radius * 0.7
                    );

                    particle.y = lantern.y + random(
                        lantern.radius * 0.35,
                        lantern.radius
                    );
                }
            }

            const opacity = particle.opacity *
                (0.7 + Math.sin(
                    time * 0.0015 + particle.phase
                ) * 0.3);

            const size = particle.radius * 7.5;
            ctx.globalAlpha = opacity;
            ctx.drawImage(
                moteSprite,
                particle.x - size / 2,
                particle.y - size / 2,
                size,
                size
            );
        });
        ctx.globalAlpha = 1;
    }

    /* -------------------------------------
       RENDER
    ------------------------------------- */

    function renderStaticFrame() {
        drawStars(0, 0);
        drawDust(0, 0);
        drawLanternParticles(0, 0);
    }

    function animate(time) {
        if (!lastTime) lastTime = time;

        const delta = Math.min(
            (time - lastTime) / 16.67,
            2
        );

        lastTime = time;

        drawStars(time, delta);
        drawDust(time, delta);
        drawLanternParticles(time, delta);

        animationFrame = requestAnimationFrame(animate);
    }

    let pausedByVisibility = false;

    function start() {
        if (animationFrame !== null) return;

        nextShootAt = performance.now() + random(1400, 2600);
        renderStaticFrame();

        if (!reducedMotion) {
            lastTime = 0;
            animationFrame = requestAnimationFrame(animate);
        }
    }

    function stop() {
        if (animationFrame !== null) {
            cancelAnimationFrame(animationFrame);
            animationFrame = null;
        }

        lastTime = 0;
    }

    /* -------------------------------------
       TAB VISIBILITY PAUSE / RESUME
    ------------------------------------- */

    function handleVisibilityChange() {
        if (document.hidden) {
            if (animationFrame !== null) {
                pausedByVisibility = true;
                stop();
            }
            return;
        }

        if (pausedByVisibility) {
            pausedByVisibility = false;
            start();
        }
    }

    /* -------------------------------------
       SCENE CHANGE LISTENER
    ------------------------------------- */

    window.addEventListener(
        "newyear:scenechange",
        event => {
            currentScene = event.detail.to;

            if (currentScene === CONFIG.lanternSceneIndex) {
                lanternParticles.forEach(particle => {
                    particle.x = random(
                        width * 0.3,
                        width * 0.7
                    );

                    particle.y = random(
                        height * 0.35,
                        height * 0.8
                    );
                });
            }

            if (!isSpecialScene()) {
                nextShootAt = performance.now() + random(1200, 2400);
            } else {
                shootingStars.length = 0;
            }

            renderStaticFrame();
        }
    );

    /* -------------------------------------
       PUBLIC API
    ------------------------------------- */

    window.Particles3D = Object.freeze({
        start,
        stop,

        refresh() {
            handleResize();
        },

        getScene() {
            return currentScene;
        }
    });

    /* -------------------------------------
       STARTUP
    ------------------------------------- */

    window.addEventListener("resize", handleResize);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    initializeParticles();
    handleResize();
    start();

    console.log("[Particles] Dreamy moving starfield & lantern atmosphere ready.");

})();
