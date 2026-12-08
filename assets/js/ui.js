/** Page behaviour: navigation, scroll effects, filters, tabs, tooltips and contact. */

export const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Size a canvas for the device pixel ratio and return its 2D context in CSS pixels. */
export function fitCanvas(canvas) {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const { width, height } = canvas.getBoundingClientRect();
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  const context = canvas.getContext("2d");
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { context, width, height };
}

/** Call `onChange(visible)` whenever an element enters or leaves the viewport. */
export function watchVisibility(element, onChange, threshold = 0) {
  if (!("IntersectionObserver" in window)) return onChange(true);
  new IntersectionObserver(([entry]) => onChange(entry.isIntersecting), { threshold }).observe(element);
}

/** Run `callback` after resizes settle. */
export function onResize(callback, delay = 150) {
  let timer;
  window.addEventListener("resize", () => {
    clearTimeout(timer);
    timer = setTimeout(callback, delay);
  });
}

/** Slow-moving market-style lines behind the page. Paused when the tab is hidden. */
export function initBackdrop() {
  const canvas = document.getElementById("ticker");
  const STEP = 9;
  const SPEED = 0.35;
  const LINES = [
    { level: 0.2, rgb: "61,220,151" }, { level: 0.42, rgb: "90,169,255" },
    { level: 0.64, rgb: "167,139,250" }, { level: 0.84, rgb: "61,220,151" },
  ];
  const next = (offset) => offset + (Math.random() - 0.5) * 20 - offset * 0.015;
  let view;
  let lines;
  let shift = 0;

  function reset() {
    view = fitCanvas(canvas);
    const points = Math.ceil(view.width / STEP) + 3;
    lines = LINES.map((line) => {
      const offsets = [0];
      for (let i = 1; i < points; i++) offsets.push(next(offsets[i - 1]));
      return { ...line, offsets };
    });
    draw();
  }

  function draw() {
    const { context, width, height } = view;
    context.clearRect(0, 0, width, height);
    for (const line of lines) {
      const gradient = context.createLinearGradient(0, 0, width, 0);
      gradient.addColorStop(0, `rgba(${line.rgb},0)`);
      gradient.addColorStop(0.3, `rgba(${line.rgb},.55)`);
      gradient.addColorStop(0.7, `rgba(${line.rgb},.55)`);
      gradient.addColorStop(1, `rgba(${line.rgb},0)`);
      context.strokeStyle = gradient;
      context.lineWidth = 1.5;
      context.beginPath();
      line.offsets.forEach((offset, i) => context.lineTo(i * STEP + shift, height * line.level + offset));
      context.stroke();
    }
  }

  function tick() {
    if (!document.hidden) {
      shift -= SPEED;
      if (shift <= -STEP) {
        shift += STEP;
        for (const line of lines) {
          line.offsets.shift();
          line.offsets.push(next(line.offsets[line.offsets.length - 1]));
        }
      }
      draw();
    }
    requestAnimationFrame(tick);
  }

  onResize(reset);
  reset();
  if (!reducedMotion) requestAnimationFrame(tick);
}

/** Sticky header state, scroll progress, mobile menu, current-section link and back-to-top. */
export function initHeader() {
  const header = document.getElementById("site-header");
  const progress = document.getElementById("progress");
  const toTop = document.getElementById("to-top");
  const button = document.getElementById("menu-button");
  const menu = document.getElementById("nav-links");

  let queued = false;
  const update = () => {
    queued = false;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    progress.style.transform = `scaleX(${max > 0 ? window.scrollY / max : 0})`;
    header.classList.toggle("scrolled", window.scrollY > 10);
    toTop.classList.toggle("show", window.scrollY > 700);
  };
  window.addEventListener("scroll", () => {
    if (!queued) requestAnimationFrame(update);
    queued = true;
  }, { passive: true });
  update();

  const setOpen = (open) => {
    button.setAttribute("aria-expanded", String(open));
    menu.classList.toggle("open", open);
  };
  button.addEventListener("click", () => setOpen(button.getAttribute("aria-expanded") !== "true"));
  menu.addEventListener("click", (event) => { if (event.target.closest("a")) setOpen(false); });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && menu.classList.contains("open")) {
      setOpen(false);
      button.focus();
    }
  });

  const links = [...menu.querySelectorAll('a[href^="#"]')];
  const sections = links.map((a) => document.querySelector(a.getAttribute("href"))).filter(Boolean);
  if (!("IntersectionObserver" in window)) return;
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      for (const a of links) {
        if (a.getAttribute("href") === `#${entry.target.id}`) a.setAttribute("aria-current", "true");
        else a.removeAttribute("aria-current");
      }
    }
  }, { rootMargin: "-45% 0px -50% 0px" });
  sections.forEach((section) => observer.observe(section));
}

/** Fade elements in as they scroll into view. */
export function initReveal() {
  const items = document.querySelectorAll(".reveal");
  if (reducedMotion || !("IntersectionObserver" in window)) {
    items.forEach((el) => el.classList.add("in"));
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("in");
      observer.unobserve(entry.target);
    }
  }, { threshold: 0.1, rootMargin: "0px 0px -5% 0px" });
  items.forEach((el) => observer.observe(el));
}

/** Count the headline numbers up when they first appear. The final text is already in the HTML. */
export function initCounters() {
  if (reducedMotion || !("IntersectionObserver" in window)) return;
  const format = (el, value) => `${el.dataset.prefix ?? ""}${value.toLocaleString("en-US")}${el.dataset.suffix ?? ""}`;
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const el = entry.target;
      const target = Number(el.dataset.count);
      const started = performance.now();
      const step = (now) => {
        const t = Math.min(1, (now - started) / 1400);
        el.textContent = format(el, Math.round(target * (1 - (1 - t) ** 3)));
        if (t < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
      observer.unobserve(el);
    }
  }, { threshold: 0.6 });
  document.querySelectorAll("[data-count]").forEach((el) => observer.observe(el));
}

/** Soft spotlight that follows the pointer across cards. */
export function initCardGlow() {
  document.addEventListener("pointermove", (event) => {
    const card = event.target.closest?.(".card");
    if (!card) return;
    const box = card.getBoundingClientRect();
    card.style.setProperty("--mx", `${event.clientX - box.left}px`);
    card.style.setProperty("--my", `${event.clientY - box.top}px`);
  }, { passive: true });
}

/** Show only projects with the chosen tag. */
export function initFilters() {
  const buttons = [...document.querySelectorAll(".filter")];
  const projects = [...document.querySelectorAll(".project")];
  const status = document.getElementById("filter-status");
  for (const button of buttons) {
    button.addEventListener("click", () => {
      const tag = button.dataset.filter;
      buttons.forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
      let shown = 0;
      for (const project of projects) {
        const match = tag === "all" || project.dataset.tags.split(" ").includes(tag);
        project.classList.toggle("is-hidden", !match);
        if (match) {
          project.classList.add("in");
          shown++;
        }
      }
      status.textContent = `Showing ${shown} project${shown === 1 ? "" : "s"}`;
      window.dispatchEvent(new Event("resize")); // canvases that were hidden need sizing
    });
  }
}

/** Accessible tabs (arrow keys, Home and End move between tabs). */
export function initTabs() {
  for (const container of document.querySelectorAll("[data-tabs]")) {
    const tabs = [...container.querySelectorAll('[role="tab"]')];
    const select = (tab, focus = false) => {
      for (const t of tabs) {
        const selected = t === tab;
        t.setAttribute("aria-selected", String(selected));
        t.tabIndex = selected ? 0 : -1;
        document.getElementById(t.getAttribute("aria-controls")).hidden = !selected;
      }
      if (focus) tab.focus();
      window.dispatchEvent(new Event("resize"));
    };
    tabs.forEach((tab, i) => {
      tab.addEventListener("click", () => select(tab));
      tab.addEventListener("keydown", (event) => {
        const moves = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 };
        if (!(event.key in moves)) return;
        event.preventDefault();
        select(tabs[(moves[event.key] + tabs.length) % tabs.length], true);
      });
    });
  }
}

/** One shared tooltip for every chart mark with a data-tip attribute (pointer and keyboard). */
export function initTooltip() {
  const tip = document.getElementById("tooltip");
  const place = (x, y) => {
    const box = tip.getBoundingClientRect();
    tip.style.left = `${Math.min(window.innerWidth - box.width - 8, Math.max(8, x - box.width / 2))}px`;
    tip.style.top = `${Math.max(8, y - box.height - 12)}px`;
  };
  const show = (target, x, y) => {
    tip.textContent = target.dataset.tip;
    tip.hidden = false;
    place(x, y);
  };
  const hide = () => { tip.hidden = true; };

  document.addEventListener("pointermove", (event) => {
    const target = event.target.closest?.("[data-tip]");
    if (target) show(target, event.clientX, event.clientY);
    else if (!tip.hidden && !document.activeElement?.matches?.("[data-tip]")) hide();
  }, { passive: true });
  document.addEventListener("focusin", (event) => {
    const target = event.target.closest?.("[data-tip]");
    if (!target) return hide();
    const box = target.getBoundingClientRect();
    show(target, box.left + box.width / 2, box.top);
  });
  document.addEventListener("focusout", hide);
  window.addEventListener("scroll", hide, { passive: true });
}

/** Copy the email address, with a visible and announced confirmation. */
export function initCopyEmail() {
  const button = document.getElementById("copy-email");
  const status = document.getElementById("copy-status");
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.email);
      status.textContent = "Copied to clipboard";
    } catch {
      status.textContent = "Copy failed: select the address above instead";
    }
    setTimeout(() => { status.textContent = ""; }, 3000);
  });
}

export function initYear() {
  document.getElementById("year").textContent = String(new Date().getFullYear());
}
