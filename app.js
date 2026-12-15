
(() => {
  const config = window.SASS_CONFIG || {};

  const connected = !!(
    config.supabaseUrl &&
    config.supabaseAnonKey &&
    window.supabase
  );

  const db = connected
    ? window.supabase.createClient(
        config.supabaseUrl,
        config.supabaseAnonKey
      )
    : null;

  const localKey = "sass07_rsvps_v1";

  let slide = 0;
  let gallerySlides = [];

  const $ = id => document.getElementById(id);

  const escapeHtml = value =>
    String(value ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c]));

  const getLocal = () => {
    try {
      return JSON.parse(localStorage.getItem(localKey) || "[]");
    } catch {
      return [];
    }
  };

  const saveLocal = rows =>
    localStorage.setItem(localKey, JSON.stringify(rows));

  // FULL-SCREEN VIEWER STYLING

  function addViewerStyles() {
    if ($("galleryViewerStyles")) return;

    const style = document.createElement("style");
    style.id = "galleryViewerStyles";

    style.textContent = `
      .gallery-slide .gallery-media {
  cursor: zoom-in;
  z-index: 2 !important;
}

.gallery-slide:after {
  pointer-events: none;
}
      .gallery-lightbox {
        position: fixed;
        inset: 0;
        z-index: 99999;
        background: rgba(0,0,0,.94);
        display: none;
        align-items: center;
        justify-content: center;
        padding: 20px;
      }

      .gallery-lightbox.open {
        display: flex;
      }

      .gallery-viewer-content {
        width: 100%;
        max-width: 1100px;
        max-height: 95vh;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 15px;
      }

      #galleryViewerMedia {
        width: 100%;
        height: 75vh;
        display: flex;
        align-items: center;
        justify-content: center;
      }

      #galleryViewerMedia img,
      #galleryViewerMedia video {
        max-width: 100%;
        max-height: 75vh;
        width: auto;
        height: auto;
        object-fit: contain;
        border-radius: 8px;
      }

      .gallery-viewer-close {
        position: absolute;
        top: 15px;
        right: 22px;
        width: 45px;
        height: 45px;
        border: 0;
        border-radius: 50%;
        background: rgba(255,255,255,.15);
        color: white;
        font-size: 32px;
        cursor: pointer;
        z-index: 2;
      }

      .gallery-viewer-caption {
        color: white;
        text-align: center;
        display: grid;
        gap: 7px;
      }

      .gallery-viewer-caption b {
        font-size: 20px;
      }

      .gallery-viewer-caption small {
        color: #ccc;
        font-size: 12px;
      }

      @media(max-width:600px) {
        .gallery-lightbox {
          padding: 12px;
        }

        #galleryViewerMedia {
          height: 70vh;
        }

        #galleryViewerMedia img,
        #galleryViewerMedia video {
          max-height: 70vh;
        }

        .gallery-viewer-close {
          top: 10px;
          right: 12px;
        }
      }
    `;

    document.head.appendChild(style);
  }

  // FULL-SCREEN GALLERY VIEWER

  function setupGalleryViewer() {
  addViewerStyles();

  let viewer = $("galleryViewer");

  if (!viewer) {
    viewer = document.createElement("div");
    viewer.id = "galleryViewer";
    viewer.className = "gallery-lightbox";

    viewer.innerHTML = `
      <button type="button"
        class="gallery-viewer-close"
        aria-label="Close viewer">&times;</button>

      <div class="gallery-viewer-content">
        <div id="galleryViewerMedia"></div>
        <div class="gallery-viewer-caption">
          <b id="galleryViewerTitle"></b>
          <small id="galleryViewerDescription"></small>
        </div>
      </div>
    `;

    document.body.appendChild(viewer);
  }

  const track = $("carouselTrack");
  const mediaBox = $("galleryViewerMedia");

  let viewerSlideIndex = 0;
  let touchStartX = 0;
  let touchStartY = 0;

  function displayViewerSlide(index) {
    const cards = [...track.children];

    if (!cards.length) return;

    viewerSlideIndex = (index + cards.length) % cards.length;

    const card = cards[viewerSlideIndex];
    const original = card.querySelector(".gallery-media");

    if (!original) return;

    const media = original.cloneNode(false);

    media.removeAttribute("loading");
    media.removeAttribute("style");

    if (media.tagName === "VIDEO") {
      media.controls = true;
      media.autoplay = false;
      media.playsInline = true;
    }

    mediaBox.innerHTML = "";
    mediaBox.appendChild(media);

    $("galleryViewerTitle").textContent =
      card.querySelector("b")?.textContent || "SASS 07 Memories";

    $("galleryViewerDescription").textContent =
      card.querySelector("small")?.textContent || "";
  }

  function closeViewer() {
    viewer.classList.remove("open");
    document.body.style.overflow = "";
    mediaBox.innerHTML = "";
  }

  const closeButton = viewer.querySelector(".gallery-viewer-close");

  if (closeButton.dataset.ready !== "true") {
    closeButton.dataset.ready = "true";
    closeButton.addEventListener("click", closeViewer);
  }

  if (viewer.dataset.backdropReady !== "true") {
    viewer.dataset.backdropReady = "true";

    viewer.addEventListener("click", event => {
      if (event.target === viewer) closeViewer();
    });

    document.addEventListener("keydown", event => {
      if (event.key === "Escape") closeViewer();
    });
  }

  // SWIPE INSIDE FULL-SCREEN VIEWER

  if (viewer.dataset.swipeReady !== "true") {
    viewer.dataset.swipeReady = "true";

    viewer.addEventListener("touchstart", event => {
      if (!event.target.closest("#galleryViewerMedia")) return;
      if (event.touches.length !== 1) return;

      touchStartX = event.touches[0].clientX;
      touchStartY = event.touches[0].clientY;
    }, { passive: true });

    viewer.addEventListener("touchend", event => {
      if (!event.changedTouches.length) return;

      const endX = event.changedTouches[0].clientX;
      const endY = event.changedTouches[0].clientY;

      const differenceX = endX - touchStartX;
      const differenceY = endY - touchStartY;

      if (
        Math.abs(differenceX) > 50 &&
        Math.abs(differenceX) > Math.abs(differenceY)
      ) {
        if (differenceX < 0) {
          displayViewerSlide(viewerSlideIndex + 1);
        } else {
          displayViewerSlide(viewerSlideIndex - 1);
        }
      }
    }, { passive: true });
  }

  if (track.dataset.viewerReady === "true") return;
  track.dataset.viewerReady = "true";

  // OPEN FULL-SCREEN VIEWER

  track.addEventListener("click", event => {
    const card = event.target.closest(".gallery-slide");
    if (!card) return;

    const index = [...track.children].indexOf(card);

    if (index < 0) return;

    displayViewerSlide(index);

    viewer.classList.add("open");
    document.body.style.overflow = "hidden";
  });
  }

  // HOMEPAGE GALLERY

  async function loadHomepageGallery() {
    if (!db) return;

    const { data, error } = await db
      .from("homepage_gallery")
      .select("id,title,caption,file_path,media_type,created_at")
      .eq("status", "published")
      .order("created_at", { ascending: false });

    if (error) {
      console.warn("Could not load homepage gallery:", error);
      return;
    }

    if (!data || !data.length) return;

    gallerySlides = data.map(item => {
      const { data: urlData } = db.storage
        .from("reunion-gallery")
        .getPublicUrl(item.file_path);

      return {
        ...item,
        publicUrl: urlData.publicUrl
      };
    });

    slide = 0;
    renderHomepageGallery();
  }

  function renderHomepageGallery() {
    const track = $("carouselTrack");
    const dots = $("carouselDots");

    if (!track || !dots) return;

    track.innerHTML = gallerySlides.map((item, index) => {
      const media = item.media_type === "video"
        ? `<video class="gallery-media"
             src="${escapeHtml(item.publicUrl)}"
             controls playsinline preload="metadata"></video>`
        : `<img class="gallery-media"
             src="${escapeHtml(item.publicUrl)}"
             alt="${escapeHtml(item.title)}"
             loading="lazy">`;

      return `
        <div class="gallery-slide">
          ${media}
          <span>${String(index + 1).padStart(2, "0")} / SASS 07 GALLERY</span>
          <b>${escapeHtml(item.title || "Reunion memories")}</b>
          <small>${escapeHtml(item.caption || "")}</small>
        </div>
      `;
    }).join("");

    dots.innerHTML = gallerySlides.map((item, index) =>
      `<button class="${index === slide ? "active" : ""}"
        aria-label="Slide ${index + 1}"
        data-slide="${index}"></button>`
    ).join("");

    dots.querySelectorAll("button").forEach(button => {
      button.addEventListener("click", () =>
        showSlide(Number(button.dataset.slide))
      );
    });

    showSlide(slide);
    setupGalleryViewer();

    const note = document.querySelector(".gallery-note");

    if (note) {
      note.textContent =
        "Shared memories from the SASS 07 community.";
    }
  }

  function showSlide(next) {
    const track = $("carouselTrack");
    const dots = $("carouselDots");

    if (!track || !dots) return;

    const count = gallerySlides.length || 3;

    slide = (next + count) % count;

    track.style.transform =
      `translateX(-${slide * 100}%)`;

    [...dots.children].forEach((dot, index) => {
      dot.classList.toggle("active", index === slide);
    });
  }

  // AUTOMATIC ATTENDEE LIST
  // AUTOMATIC APPROVED ALUMNI ROLL CALL

  async function getRsvps() {
    if (!db) return [];

    const { data, error } = await db
      .from("alumni_roll_call")
      .select("id,name,created_at")
      .order("created_at", { ascending: false });

    if (error) {
      console.warn("Could not load alumni roll call:", error);
      return [];
    }

    return data || [];
  }

  async function renderAttendees() {
    const rows = await getRsvps();

    $("attendeeCount").textContent = rows.length;

    $("attendeeList").innerHTML = rows.length
      ? rows.map(r =>
          `<span class="attendee-chip">${escapeHtml(r.name)}</span>`
        ).join("")
      : '<p class="empty-state">No approved alumni have joined the roll call yet.</p>';
  }

  // Refresh the roll call automatically every 30 seconds.
  setInterval(renderAttendees, 30000);
  // RSVP FORM

  $("rsvpForm").addEventListener("submit", async e => {
    e.preventDefault();

    const form = e.currentTarget;
    const button = form.querySelector("button[type=submit]");

    const data = Object.fromEntries(
      new FormData(form).entries()
    );

    if (data.phone.replace(/\D/g, "").length < 7) {
      $("rsvpFeedback").textContent =
        "Please enter a valid phone number.";
      return;
    }

    button.disabled = true;
    button.textContent = "Submitting…";

    try {
      if (db) {
        const { error } = await db
          .from("rsvps")
          .insert([{
            name: data.name.trim(),
            phone: data.phone.trim(),
            email: data.email.trim() || null,
            attendance: data.attendance,
            message: data.message.trim() || null
          }]);

        if (error) throw error;

      } else {
        const rows = getLocal();

        rows.unshift({
          ...data,
          id: Date.now(),
          created_at: new Date().toISOString()
        });

        saveLocal(rows);
      }

      $("rsvpFeedback").textContent = db
        ? "Thanks! Your RSVP has been received."
        : "Thanks! Your RSVP is saved on this device. Connect Supabase to share registrations online.";

      form.reset();

      await renderAttendees();

    } catch (err) {
      console.error(err);

      $("rsvpFeedback").textContent =
        "We couldn't submit your RSVP. Please try again or contact an organiser.";

    } finally {
      button.disabled = false;
      button.innerHTML =
        'Submit my RSVP <span>↗</span>';
    }
  });

  // GALLERY NAVIGATION

  $("prevSlide").addEventListener("click", () =>
    showSlide(slide - 1)
  );

  $("nextSlide").addEventListener("click", () =>
    showSlide(slide + 1)
  );

  // MOBILE NAVIGATION

  $("menuToggle").addEventListener("click", () =>
    $("nav").classList.toggle("open")
  );

  $("nav").querySelectorAll("a").forEach(a => {
    a.addEventListener("click", () =>
      $("nav").classList.remove("open")
    );
  });

  // COUNTDOWN

  function countdown() {
    const target = new Date(
      "2026-12-27T14:00:00+01:00"
    ).getTime();

    const diff = target - Date.now();

    if (diff <= 0) {
      $("countdown").innerHTML =
        "<b>IT'S REUNION TIME!</b>";
      return;
    }

    const vals = [
      Math.floor(diff / 86400000),
      Math.floor(diff / 3600000) % 24,
      Math.floor(diff / 60000) % 60,
      Math.floor(diff / 1000) % 60
    ];

    ["days", "hours", "minutes", "seconds"].forEach((id, i) => {
      $(id).textContent =
        String(vals[i]).padStart(2, "0");
    });
  }

  // START WEBSITE

  countdown();
  setInterval(countdown, 1000);

  renderAttendees();
  loadHomepageGallery();

  // AUTOMATIC GALLERY SLIDING - EVERY 5 SECONDS

  setInterval(() => {
    if (!gallerySlides.length) return;

    const currentSlide = $("carouselTrack")
      .children[slide];

    const video = currentSlide?.querySelector("video");

    if (video && !video.paused && !video.ended) {
      return;
    }

    showSlide(slide + 1);

  }, 5000);

})();
