// Bewegung und kleine Bedienhilfen. Ohne dieses Skript bleibt alles bedienbar:
// Screenshots öffnen sich als Bilddatei, Fragen klappen ohne Animation auf.
(() => {
  "use strict";

  const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";
  const EASE_DRAWER = "cubic-bezier(0.32, 0.72, 0, 1)";
  const english = document.documentElement.lang === "en";
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const canAnimate = typeof Element.prototype.animate === "function";

  /* index.html?video=coaching#videos öffnet direkt den passenden Reiter. */
  const chosenVideo = new URLSearchParams(window.location.search).get("video");
  if (chosenVideo) {
    const tab = document.getElementById(`vt-${chosenVideo}`);
    if (tab) tab.checked = true;
  }

  /* Beim Wechsel des Reiters läuft das vorige Video nicht unsichtbar weiter. */
  document.querySelectorAll('input[name="video-tab"]').forEach((tab) => {
    tab.addEventListener("change", () => {
      document.querySelectorAll(".video-panel video").forEach((video) => video.pause());
    });
  });

  /* Gestaffeltes Einblenden: nur, was beim Laden noch unter dem Bildrand liegt. */

  function setUpReveal() {
    if (reducedMotion.matches || !("IntersectionObserver" in window)) return;
    const delays = [0, 60, 110, 150, 180, 205, 225];

    const observer = new IntersectionObserver((entries) => {
      entries
        .filter((entry) => entry.isIntersecting)
        .forEach((entry, index) => {
          const item = entry.target;
          observer.unobserve(item);
          item.style.transitionDelay = `${delays[Math.min(index, delays.length - 1)]}ms`;
          item.classList.add("is-in");
          setTimeout(() => {
            item.classList.remove("reveal", "is-in");
            item.style.transitionDelay = "";
          }, 900);
        });
      // Oben weit offen: Beim schnellen Scrollen Übersprungenes gilt als gesehen.
    }, { rootMargin: "100000px 0px -8% 0px" });

    document.querySelectorAll(".roles > article, .bento > .bento-tile").forEach((item) => {
      if (item.getBoundingClientRect().top < window.innerHeight) return;
      item.classList.add("reveal");
      observer.observe(item);
    });
  }

  /* Häufige Fragen: Ersatz für Browser, die das Aufklappen nicht per CSS bewegen (Safari, Firefox). */

  function setUpDetails() {
    if (!canAnimate || CSS.supports("interpolate-size", "allow-keywords")) return;
    document.querySelectorAll("details").forEach((details) => {
      const summary = details.querySelector("summary");
      let running = null;

      summary.addEventListener("click", (event) => {
        // Per Tastatur (detail === 0) und bei reduzierter Bewegung sofort umschalten.
        if (event.detail === 0 || reducedMotion.matches) {
          if (running) running.cancel();
          running = null;
          if (details.classList.contains("is-closing")) {
            // War schon am Zugehen: Die Umschaltung öffnet wieder.
            details.classList.remove("is-closing");
            event.preventDefault();
          }
          return;
        }
        if (event.target.closest("a")) return;
        event.preventDefault();

        const from = details.offsetHeight;
        const opening = !details.open || details.classList.contains("is-closing");
        if (running) running.cancel();
        details.classList.toggle("is-closing", !opening);
        if (opening) details.open = true;

        const borders = details.offsetHeight - details.clientHeight;
        const to = opening ? details.offsetHeight : summary.offsetHeight + borders;
        details.style.overflow = "hidden";
        const animation = details.animate(
          [{ height: `${from}px` }, { height: `${to}px` }],
          { duration: opening ? 220 : 150, easing: EASE_OUT }
        );
        running = animation;
        animation.onfinish = () => {
          if (!opening) details.open = false;
          details.classList.remove("is-closing");
          details.style.overflow = "";
          running = null;
        };
        animation.oncancel = () => {
          details.style.overflow = "";
        };
      });
    });
  }

  /* E-Mail-Adresse kopieren: Symbolwechsel und kurzer Erfolgsimpuls. */

  function setUpCopy() {
    if (!navigator.clipboard) return;
    document.querySelectorAll(".copy-button").forEach((button) => {
      const status = button.parentElement.querySelector(".copy-status");
      let timer = 0;
      button.hidden = false;
      button.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(button.dataset.copy);
        } catch {
          status.textContent = button.dataset.failed;
          return;
        }
        button.classList.add("is-copied");
        status.textContent = button.dataset.done;
        clearTimeout(timer);
        timer = setTimeout(() => {
          button.classList.remove("is-copied");
          status.textContent = "";
        }, 2000);
      });
    });
  }

  /* Screenshots: wachsen aus der Kachel heraus und kehren dorthin zurück. */

  function setUpLightbox() {
    const links = document.querySelectorAll(".bento-shot, .shot > a");
    if (!links.length || !canAnimate || typeof HTMLDialogElement !== "function") return;

    const dialog = document.createElement("dialog");
    dialog.className = "lightbox";
    const shade = document.createElement("div");
    shade.className = "lightbox-shade";
    const stage = document.createElement("div");
    stage.className = "lightbox-stage";
    const image = document.createElement("img");
    image.draggable = false;
    stage.append(image);
    const close = document.createElement("button");
    close.type = "button";
    close.className = "lightbox-close";
    close.setAttribute("aria-label", english ? "Close" : "Schließen");
    close.innerHTML = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    dialog.append(shade, stage, close);
    document.body.append(dialog);

    let trigger = null;
    let closing = false;
    let drag = null;
    let animations = [];

    // Lage des Bildes ohne laufende Verschiebung.
    const restingBox = () => ({
      left: stage.offsetLeft + image.offsetLeft,
      top: stage.offsetTop + image.offsetTop,
      width: image.offsetWidth,
      height: image.offsetHeight
    });

    // Verschiebung und Beschnitt, mit denen das große Bild genau auf der Kachel liegt.
    const triggerState = () => {
      const thumb = trigger.querySelector("img");
      const thumbBox = thumb.getBoundingClientRect();
      const frame = trigger.getBoundingClientRect();
      const box = restingBox();
      const ratio = box.width / box.height;
      const covers = getComputedStyle(thumb).objectFit === "cover";
      const width = covers ? Math.max(thumbBox.width, thumbBox.height * ratio) : thumbBox.width;
      const scale = width / box.width;
      const inset = (value) => `${Math.max(0, value / scale)}px`;
      const styles = getComputedStyle(trigger);
      const radius = (corner) => `${(parseFloat(styles[corner]) || 0) / scale}px`;
      const clip = [
        inset(frame.top - thumbBox.top),
        inset(thumbBox.left + width - frame.right),
        inset(thumbBox.top + width / ratio - frame.bottom),
        inset(frame.left - thumbBox.left)
      ].join(" ");
      const corners = ["borderTopLeftRadius", "borderTopRightRadius", "borderBottomRightRadius", "borderBottomLeftRadius"].map(radius).join(" ");
      return {
        x: thumbBox.left - box.left,
        y: thumbBox.top - box.top,
        transform: `translate(${thumbBox.left - box.left}px, ${thumbBox.top - box.top}px) scale(${scale})`,
        clipPath: `inset(${clip} round ${corners})`
      };
    };

    const restState = { transform: "translate(0px, 0px) scale(1)", clipPath: "inset(0px 0px 0px 0px round 12px 12px 12px 12px)" };

    // Leichter Bogen quer zur Flugrichtung, damit das Bild nicht auf einer Geraden gleitet.
    const arc = (x, y, duration) => {
      const bend = Math.min(36, Math.hypot(x, y) * 0.09);
      const peak = Math.abs(x) > Math.abs(y)
        ? `translate(0px, ${-bend}px)`
        : `translate(${x > 0 ? -bend : bend}px, 0px)`;
      return stage.animate([
        { transform: "translate(0px, 0px)", easing: "cubic-bezier(0.33, 1, 0.68, 1)" },
        { transform: peak, offset: 0.35, easing: "cubic-bezier(0.65, 0, 0.35, 1)" },
        { transform: "translate(0px, 0px)" }
      ], { duration });
    };

    const stopAnimations = () => {
      animations.forEach((animation) => animation.cancel());
      animations = [];
    };

    const finish = () => {
      stopAnimations();
      image.style.transform = "";
      image.style.clipPath = "";
      shade.style.opacity = "";
      if (trigger) trigger.classList.remove("is-lifted");
      closing = false;
      drag = null;
      if (dialog.open) dialog.close();
    };

    const open = (link) => {
      if (dialog.open) return;
      finish();
      trigger = link;
      const thumb = link.querySelector("img");
      image.width = Number(thumb.getAttribute("width"));
      image.height = Number(thumb.getAttribute("height"));
      image.alt = thumb.alt;
      image.src = link.href;
      dialog.setAttribute("aria-label", thumb.alt);
      dialog.showModal();

      if (reducedMotion.matches) {
        animations = [dialog.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: "ease" })];
        return;
      }
      const start = triggerState();
      link.classList.add("is-lifted");
      animations = [
        image.animate([{ transform: start.transform, clipPath: start.clipPath }, restState], { duration: 420, easing: EASE_DRAWER }),
        shade.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: EASE_OUT }),
        close.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: 160, easing: "ease", fill: "backwards" }),
        arc(start.x, start.y, 420)
      ];
    };

    const dismiss = () => {
      if (!dialog.open || closing) return;
      closing = true;
      drag = null;

      if (reducedMotion.matches) {
        stopAnimations();
        animations = [dialog.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: "ease", fill: "forwards" })];
        animations[0].onfinish = finish;
        return;
      }

      // Vom aktuellen Stand aus zurück, auch mitten im Öffnen oder Ziehen.
      const imageStyle = getComputedStyle(image);
      const matrix = new DOMMatrixReadOnly(imageStyle.transform);
      const offset = new DOMMatrixReadOnly(getComputedStyle(stage).transform);
      const from = {
        transform: `translate(${matrix.e + offset.e}px, ${matrix.f + offset.f}px) scale(${matrix.a})`,
        clipPath: imageStyle.clipPath === "none" ? restState.clipPath : imageStyle.clipPath
      };
      const shadeFrom = getComputedStyle(shade).opacity;
      stopAnimations();
      trigger.classList.add("is-lifted");
      const end = triggerState();
      const back = image.animate(
        [from, { transform: end.transform, clipPath: end.clipPath }],
        { duration: 300, easing: EASE_DRAWER, fill: "forwards" }
      );
      animations = [
        back,
        shade.animate([{ opacity: shadeFrom }, { opacity: 0 }], { duration: 260, easing: EASE_OUT, fill: "forwards" }),
        close.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: "ease", fill: "forwards" })
      ];
      back.onfinish = finish;
    };

    links.forEach((link) => {
      link.addEventListener("click", (event) => {
        // Neuer Tab, Download usw. bleiben beim Browser.
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        open(link);
      });
    });

    close.addEventListener("click", dismiss);
    stage.addEventListener("click", (event) => {
      if (event.target === stage) dismiss();
    });
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      dismiss();
    });
    dialog.addEventListener("close", () => {
      // Das Ereignis kommt verzögert: Eine inzwischen neu geöffnete Ansicht bleibt offen.
      if (!dialog.open) finish();
    });
    dialog.addEventListener("wheel", (event) => {
      if (!event.ctrlKey) event.preventDefault();
    }, { passive: false });

    /* Direktes Ziehen: Das Bild folgt dem Finger 1:1 und fliegt beim Loslassen zurück. */

    const zoomed = () => Boolean(window.visualViewport && window.visualViewport.scale > 1.01);
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", () => dialog.classList.toggle("is-zoomed", zoomed()));
    }

    const settle = () => {
      drag = null;
      image.classList.remove("is-dragging");
      if (closing || !dialog.open) return;
      const from = image.style.transform || "translate(0px, 0px)";
      const shadeFrom = getComputedStyle(shade).opacity;
      image.style.transform = "";
      shade.style.opacity = "";
      if (reducedMotion.matches) return;
      stopAnimations();
      animations = [
        image.animate([{ transform: from }, { transform: "translate(0px, 0px)" }], { duration: 320, easing: EASE_OUT }),
        shade.animate([{ opacity: shadeFrom }, { opacity: 1 }], { duration: 320, easing: EASE_OUT })
      ];
    };

    image.addEventListener("pointerdown", (event) => {
      if (drag) {
        // Zweiter Finger: Zoomen statt ziehen.
        settle();
        return;
      }
      if (event.button !== 0 || !event.isPrimary || closing || zoomed()) return;
      // Ein noch fliegendes Bild lässt sich aus der Bewegung greifen.
      const matrix = new DOMMatrixReadOnly(getComputedStyle(image).transform);
      const settled = Math.abs(matrix.a - 1) < 0.02;
      if (!settled) return;
      stopAnimations();
      image.setPointerCapture(event.pointerId);
      image.classList.add("is-dragging");
      drag = {
        id: event.pointerId,
        startX: event.clientX - matrix.e,
        startY: event.clientY - matrix.f,
        x: matrix.e,
        y: matrix.f,
        samples: [{ x: event.clientX, y: event.clientY, time: event.timeStamp }]
      };
      image.style.transform = `translate(${matrix.e}px, ${matrix.f}px)`;
    });

    image.addEventListener("pointermove", (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      drag.x = event.clientX - drag.startX;
      drag.y = event.clientY - drag.startY;
      drag.samples.push({ x: event.clientX, y: event.clientY, time: event.timeStamp });
      drag.samples = drag.samples.filter((sample) => event.timeStamp - sample.time < 100);
      image.style.transform = `translate(${drag.x}px, ${drag.y}px)`;
      shade.style.opacity = String(Math.max(0.35, 1 - Math.hypot(drag.x, drag.y) / 600));
    });

    image.addEventListener("pointerup", (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      const { x, y, samples } = drag;
      const first = samples[0];
      const elapsed = Math.max(1, event.timeStamp - first.time);
      const speed = Math.hypot(event.clientX - first.x, event.clientY - first.y) / elapsed;
      const distance = Math.hypot(x, y);
      image.classList.remove("is-dragging");
      if (distance > 120 || (distance > 24 && speed > 0.5)) {
        dismiss();
      } else if (distance > 0) {
        settle();
      } else {
        drag = null;
      }
    });

    image.addEventListener("pointercancel", (event) => {
      if (drag && event.pointerId === drag.id) settle();
    });
  }

  setUpReveal();
  setUpDetails();
  setUpCopy();
  setUpLightbox();
})();
