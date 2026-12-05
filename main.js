/* ==========================================================================
   MY WEDDING ART (mywedding.art) — Lightweight Interactive Choreography
   Zero dependencies · Passive scroll · Accessible pills · Static form ready
   ========================================================================== */

(() => {
  "use strict";

  /**
   * LIVE SUPABASE + RESEND DELIVERY CONFIGURATION
   * Saves every inquiry into public.studio_inquiries and emails hello@mywedding.art via Resend.
   */
  const INQUIRY_CONFIG = {
    endpoint: "https://gfkpxyxgrfaumyqalgpg.supabase.co/functions/v1/mywedding-api",
    fallbackEmail: "hello@mywedding.art"
  };

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* 1. Whisper Floating Navigation Scroll State */
  const header = document.getElementById("site-header");
  if (header) {
    const syncHeader = () => {
      header.classList.toggle("is-scrolled", window.scrollY > 36);
    };
    syncHeader();
    window.addEventListener("scroll", syncHeader, { passive: true });
  }

  /* 2. Dynamic Copyright Year */
  const yearEl = document.getElementById("year");
  if (yearEl) {
    yearEl.textContent = String(Math.max(2026, new Date().getFullYear()));
  }

  /* 3. Couture Scroll Unmask (IntersectionObserver — runs once per element) */
  const reveals = document.querySelectorAll(".reveal");
  if (prefersReducedMotion || !("IntersectionObserver" in window)) {
    reveals.forEach((el) => el.classList.add("is-inview"));
  } else {
    const observer = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-inview");
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: "0px 0px -36px 0px" }
    );
    reveals.forEach((el) => observer.observe(el));
  }

  /* 4. Hero Video Reduced-Motion Respect & Reliable Silent Autoplay */
  const heroVideo = document.getElementById("hero-video");
  if (heroVideo) {
    if (prefersReducedMotion) {
      heroVideo.pause();
    } else {
      heroVideo.muted = true;
      const playPromise = heroVideo.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {});
      }
    }
  }

  /* 5. Interactive Stationery Pill Selectors (Single & Multi-Select) */
  const pillGroups = document.querySelectorAll("[data-pill-group]");
  pillGroups.forEach((group) => {
    const name = group.dataset.pillGroup;
    const mode = group.dataset.mode || "single";
    const maxSel = parseInt(group.dataset.max || "0", 10);
    const hiddenInput = document.getElementById(`input-${name}`);
    const buttons = Array.from(group.querySelectorAll(".choice-pill"));

    const syncHidden = () => {
      if (!hiddenInput) return;
      const active = buttons
        .filter((b) => b.getAttribute("aria-pressed") === "true")
        .map((b) => b.dataset.value);
      hiddenInput.value = active.join(", ");
    };

    buttons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const isSelected = btn.getAttribute("aria-pressed") === "true";

        if (mode === "single") {
          // Required groups (languages, timeline) stay selected once chosen
          const allowDeselect = name !== "languages" && name !== "timeline";
          buttons.forEach((b) => b.setAttribute("aria-pressed", "false"));
          if (!isSelected || !allowDeselect) {
            btn.setAttribute("aria-pressed", "true");
          }
        } else {
          if (isSelected) {
            btn.setAttribute("aria-pressed", "false");
          } else {
            if (maxSel > 0) {
              const currentlySelected = buttons.filter(
                (b) => b.getAttribute("aria-pressed") === "true"
              );
              if (currentlySelected.length >= maxSel) {
                currentlySelected[0].setAttribute("aria-pressed", "false");
              }
            }
            btn.setAttribute("aria-pressed", "true");
          }
        }

        syncHidden();
        const wrap = group.closest(".field");
        if (wrap && hiddenInput && hiddenInput.value.trim()) {
          wrap.classList.remove("has-error");
        }
      });
    });

    syncHidden();
  });

  /* 6. Auto-Growing Textarea for Effortless Mobile Writing */
  const notesInput = document.getElementById("wedding-notes");
  if (notesInput) {
    notesInput.addEventListener("input", () => {
      notesInput.style.height = "auto";
      notesInput.style.height = `${Math.min(280, notesInput.scrollHeight)}px`;
    });
  }

  /* 7. Bespoke Inquiry Form Validation & Submission */
  const form = document.getElementById("inquiry-form");
  const confirmation = document.getElementById("inquiry-confirmation");
  const confHeading = document.getElementById("confirmation-heading");
  const confText = document.getElementById("confirmation-text");
  const mailtoFallback = document.getElementById("mailto-fallback");
  const resetBtn = document.getElementById("reset-form-btn");
  const submitBtn = document.getElementById("submit-btn");
  const submitLabel = document.getElementById("submit-label");

  if (form && confirmation) {
    const requiredFields = [
      { id: "couple-names", key: "names", check: (v) => v.trim().length >= 2 },
      { id: "couple-email", key: "email", check: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) },
      { id: "contact-handle", key: "contact", check: (v) => v.trim().length >= 3 },
      { id: "wedding-date", key: "date", check: (v) => v.trim().length >= 2 },
      { id: "wedding-location", key: "location", check: (v) => v.trim().length >= 2 },
      {
        id: "input-timeline",
        key: "timeline",
        check: (v) => v.trim().length > 0,
        focusEl: () => form.querySelector('[data-pill-group="timeline"] .choice-pill')
      }
    ];

    requiredFields.forEach(({ id, key, check }) => {
      const input = document.getElementById(id);
      const wrap = form.querySelector(`[data-field="${key}"]`);
      if (!input || !wrap) return;
      input.addEventListener("input", () => {
        if (wrap.classList.contains("has-error") && check(input.value)) {
          wrap.classList.remove("has-error");
        }
      });
    });

    const buildSummaryBody = (data) => {
      const lines = [
        `Couple's Names: ${data.couple_names}`,
        `Email: ${data.email}`,
        `Phone / Instagram: ${data.contact_handle || "Not provided"}`,
        `Wedding Date: ${data.wedding_date}`,
        `Location & Venue: ${data.wedding_location}`,
        `Languages Needed: ${data.languages || "English only"}`,
        `Celebration Atmosphere: ${data.atmosphere || "Not specified"}`,
        `Envisioned Scope: ${data.scope || "Digital Invitation & RSVP"}`,
        `Target Send-Out Timeline: ${data.timeline || "Not specified"}`,
        `Moodboard / Reference: ${data.moodboard_url || "None provided"}`,
        "",
        "Celebration Notes:",
        data.notes || "—"
      ];
      return lines.join("\n");
    };

    form.addEventListener("submit", async (e) => {
      e.preventDefault();

      // Honeypot check
      const hp = form.querySelector('input[name="botcheck"]');
      if (hp && hp.checked) return;

      // Gentle inline validation
      let firstInvalid = null;
      requiredFields.forEach(({ id, key, check, focusEl }) => {
        const input = document.getElementById(id);
        const wrap = form.querySelector(`[data-field="${key}"]`);
        if (!input || !wrap) return;
        const ok = check(input.value);
        wrap.classList.toggle("has-error", !ok);
        if (!ok && !firstInvalid) firstInvalid = focusEl ? focusEl() || input : input;
      });

      if (firstInvalid) {
        firstInvalid.focus({ preventScroll: false });
        firstInvalid.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }

      const fd = new FormData(form);
      const data = Object.fromEntries(fd.entries());
      const firstName = (data.couple_names || "").trim();

      submitBtn.disabled = true;
      submitLabel.textContent = "Sending your note...";

      let deliveredLive = false;
      if (INQUIRY_CONFIG.endpoint) {
        try {
          const res = await fetch(INQUIRY_CONFIG.endpoint, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json"
            },
            body: JSON.stringify({
              action: "inquiry",
              ...data
            })
          });
          const result = await res.json().catch(() => null);
          deliveredLive = Boolean(res.ok && result && result.ok === true);
        } catch {
          deliveredLive = false;
        }
      }

      // Prepare pre-filled email fallback if network delivery fails
      if (mailtoFallback) {
        const subject = encodeURIComponent(`Wedding Invitation Inquiry — ${firstName}`);
        const body = encodeURIComponent(buildSummaryBody(data));
        mailtoFallback.href = `mailto:${INQUIRY_CONFIG.fallbackEmail}?subject=${subject}&body=${body}`;
        mailtoFallback.style.display = deliveredLive ? "none" : "inline-flex";
      }

      if (confHeading) {
        if (deliveredLive) {
          confHeading.textContent = firstName
            ? `Thank you, ${firstName}. Your note has arrived.`
            : "Thank you. Your note has arrived.";
        } else {
          confHeading.textContent = "We couldn't reach the studio just now.";
        }
      }

      if (confText) {
        confText.textContent = deliveredLive
          ? "We will review the details of your celebration and reply personally within 48 hours with a tailored quote and an initial creative direction for your invitation."
          : "Please tap below to send your pre-filled inquiry directly by email, or write to us at hello@mywedding.art.";
      }

      form.style.display = "none";
      confirmation.classList.add("is-visible");
      confirmation.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "center" });

      submitBtn.disabled = false;
      submitLabel.textContent = "Request Quote & Concept";
    });

    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        form.reset();
        form.style.display = "flex";
        confirmation.classList.remove("is-visible");
        // Restore default single-select pills
        document.querySelectorAll('[data-pill-group="languages"] .choice-pill').forEach((b, i) => {
          b.setAttribute("aria-pressed", i === 0 ? "true" : "false");
        });
        document.querySelectorAll('[data-pill-group="scope"] .choice-pill').forEach((b, i) => {
          b.setAttribute("aria-pressed", i === 0 ? "true" : "false");
        });
        document.querySelectorAll('[data-pill-group="atmosphere"] .choice-pill, [data-pill-group="timeline"] .choice-pill').forEach((b) => {
          b.setAttribute("aria-pressed", "false");
        });
        document.getElementById("input-languages").value = "English only";
        document.getElementById("input-scope").value = "Digital Invitation & RSVP";
        document.getElementById("input-atmosphere").value = "";
        document.getElementById("input-timeline").value = "";
      });
    }
  }
})();
