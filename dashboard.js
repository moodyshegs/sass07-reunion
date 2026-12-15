
(() => {
  const cfg = window.SASS_CONFIG || {};
  const ready = !!(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase);
  const client = ready
    ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey)
    : null;

  const $ = id => document.getElementById(id);

  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));

  const MAX_FILE_SIZE = 50 * 1024 * 1024;

  let currentUser = null;
  let profile = null;
  let classmates = [];
  let announcements = [];
  let memories = [];

  const date = v => v
    ? new Date(v).toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric"
      })
    : "";

  function initials(name) {
    return (name || "?")
      .split(/\s+/)
      .map(w => w[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();
  }

  function validFile(file) {
    if (!file) return "Please choose a file.";
    if (file.size > MAX_FILE_SIZE) {
      return "This file is larger than 50 MB. Please choose a smaller file.";
    }

    const allowed = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif",
      "video/mp4",
      "video/webm",
      "video/quicktime"
    ];

    if (!allowed.includes(file.type)) {
      return "This file type is not supported. Choose a JPG, PNG, WEBP, GIF, MP4, WEBM or MOV file.";
    }

    return "";
  }

  function fileExtension(file) {
    const extensions = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "image/gif": "gif",
      "video/mp4": "mp4",
      "video/webm": "webm",
      "video/quicktime": "mov"
    };

    return extensions[file.type] || "file";
  }

  async function signedMediaUrl(path) {
    if (!path) return null;

    const { data, error } = await client.storage
      .from("member-media")
      .createSignedUrl(path, 3600);

    if (error) {
      console.error("Could not create media link:", error);
      return null;
    }

    return data?.signedUrl || null;
  }

  function state(msg) {
    $("accessState").textContent = msg;
    $("accessState").hidden = false;
    $("memberApp").hidden = true;
  }

  function go(view) {
    document.querySelectorAll(".app-view").forEach(x =>
      x.classList.toggle("active", x.id === "view-" + view)
    );

    document.querySelectorAll(".side-link").forEach(x =>
      x.classList.toggle("active", x.dataset.view === view)
    );
  }

  document.querySelectorAll("[data-view]").forEach(b =>
    b.addEventListener("click", () => go(b.dataset.view))
  );

  document.querySelectorAll("[data-go]").forEach(b =>
    b.addEventListener("click", () => go(b.dataset.go))
  );

  $("signOutBtn").onclick = async () => {
    if (client) await client.auth.signOut();
    location.href = "portal.html";
  };

  async function load() {
    if (!ready) {
      state("The alumni portal is in preview mode. Connect your Supabase project in config.js and run the SQL setup before members can sign in.");
      return;
    }

    const { data: { session }, error } = await client.auth.getSession();

    if (error || !session) {
      location.href = "portal.html";
      return;
    }

    currentUser = session.user;

    const { data: p, error: pe } = await client
      .from("alumni_profiles")
      .select("id,full_name,phone,city,occupation,bio,school_arm,approval_status,avatar_path")
      .eq("id", currentUser.id)
      .maybeSingle();

    if (pe || !p) {
      state("We couldn't load your membership profile. Please contact an organiser.");
      return;
    }

    profile = p;

    if (p.approval_status !== "approved") {
      state(
        p.approval_status === "rejected"
          ? "Your membership request was not approved. Please contact a reunion organiser."
          : "Your membership request is still awaiting organiser approval. Once approved, you can access the alumni community."
      );
      return;
    }

    $("accessState").hidden = true;
    $("memberApp").hidden = false;

    $("memberGreeting").textContent =
      "Hello, " + (p.full_name || "Member").split(" ")[0];

    $("profileArm").value = p.school_arm || "";
    $("armPanel").hidden = !!p.school_arm;

    $("profilePhone").value = p.phone || "";
    $("profileCity").value = p.city || "";
    $("profileOccupation").value = p.occupation || "";
    $("profileBio").value = p.bio || "";

    const hasProfileDetails = !!(
      p.city || p.occupation || p.bio
    );

    $("profilePanel").hidden = hasProfileDetails;
    $("editProfileBtn").hidden = !hasProfileDetails;

    const { data: isAdmin } = await client.rpc("is_reunion_admin");

    if (isAdmin) $("adminLink").hidden = false;

    await Promise.all([
      loadDirectory(),
      loadAnnouncements(),
      loadMemories()
    ]);
  }

  // Update the member's school arm.
  $("armForm").addEventListener("submit", async e => {
    e.preventDefault();

    const button = e.currentTarget.querySelector("button");
    const arm = $("profileArm").value;

    if (!arm) {
      $("armFeedback").textContent = "Please select your school arm.";
      return;
    }

    button.disabled = true;
    button.textContent = "Saving…";

    const { error } = await client
      .from("alumni_profiles")
      .update({ school_arm: arm })
      .eq("id", currentUser.id);

    if (error) {
      $("armFeedback").textContent =
        "We couldn't save your school arm. Please try again.";
    } else {
      $("armFeedback").textContent =
        "Your school arm has been updated successfully.";

      profile.school_arm = arm;
      $("armPanel").hidden = true;

      const me = classmates.find(x => x.id === currentUser.id);
      if (me) me.school_arm = arm;

      renderDirectory();
    }

    button.disabled = false;
    button.textContent = "Save school arm";
  });

  // Save profile details and optional profile picture.
  $("profileForm").addEventListener("submit", async e => {
    e.preventDefault();

    const button = e.currentTarget.querySelector("button");
    const avatarFile = $("avatarFile").files[0];

    const updates = {
      phone: $("profilePhone").value.trim(),
      city: $("profileCity").value.trim(),
      occupation: $("profileOccupation").value.trim(),
      bio: $("profileBio").value.trim()
    };

    if (avatarFile) {
      const problem = validFile(avatarFile);

      if (problem) {
        $("profileFeedback").textContent = problem;
        return;
      }

      if (!avatarFile.type.startsWith("image/")) {
        $("profileFeedback").textContent =
          "Your profile picture must be an image.";
        return;
      }
    }

    button.disabled = true;
    button.textContent = "Saving…";
    $("profileFeedback").textContent = "";

    let newAvatarPath = null;

    if (avatarFile) {
      newAvatarPath =
        currentUser.id + "/avatar-" + Date.now() + "." +
        fileExtension(avatarFile);

      const { error: uploadError } = await client.storage
        .from("member-media")
        .upload(newAvatarPath, avatarFile, {
          cacheControl: "3600",
          upsert: false,
          contentType: avatarFile.type
        });

      if (uploadError) {
        console.error(uploadError);
        $("profileFeedback").textContent =
          "We couldn't upload your profile picture. Please try again.";
        button.disabled = false;
        button.textContent = "Save profile changes";
        return;
      }

      updates.avatar_path = newAvatarPath;
    }

    const { error } = await client
      .from("alumni_profiles")
      .update(updates)
      .eq("id", currentUser.id);

    if (error) {
      if (newAvatarPath) {
        await client.storage.from("member-media").remove([newAvatarPath]);
      }

      console.error(error);
      $("profileFeedback").textContent =
        "We couldn't save your profile. Please try again.";
    } else {
      Object.assign(profile, updates);

      const me = classmates.find(x => x.id === currentUser.id);
      if (me) Object.assign(me, updates);

      $("profileFeedback").textContent =
        "Your profile has been updated successfully.";

      $("profilePanel").hidden = true;
      $("editProfileBtn").hidden = false;
      $("avatarFile").value = "";

      renderDirectory();
    }

    button.disabled = false;
    button.textContent = "Save profile changes";
  });

  $("editProfileBtn").addEventListener("click", () => {
    $("profilePanel").hidden = false;
    $("editProfileBtn").hidden = true;
  });

  // Load approved classmates.
  async function loadDirectory() {
    const { data, error } = await client
      .from("alumni_profiles")
      .select("id,full_name,city,occupation,bio,school_arm,avatar_path")
      .eq("approval_status", "approved")
      .order("full_name");

    if (error) {
      console.error(error);
      $("directoryGrid").innerHTML =
        '<p class="empty-state">Could not load the class directory.</p>';
      return;
    }

    classmates = data || [];

    $("statMembers").textContent = classmates.length;

    renderDirectory();
  }

  // Render clickable classmate cards.
  function renderDirectory() {
    const q = $("directorySearch").value.toLowerCase().trim();
    const selectedArm = $("armFilter").value;

    const rows = classmates.filter(x => {
      const matchesSearch = [
        x.full_name,
        x.city,
        x.occupation,
        x.bio,
        x.school_arm
      ].join(" ").toLowerCase().includes(q);

      const matchesArm =
        selectedArm === "all" || x.school_arm === selectedArm;

      return matchesSearch && matchesArm;
    });

    $("directoryCount").textContent =
      rows.length + (rows.length === 1 ? " classmate" : " classmates");

    $("directoryGrid").innerHTML = rows.length
      ? rows.map(x => `
          <article
            class="person-card"
            data-member-id="${esc(x.id)}"
            tabindex="0"
            role="button"
            aria-label="View ${esc(x.full_name)}'s profile"
            style="cursor:pointer"
          >
            <div class="person-avatar" data-avatar-id="${esc(x.id)}">
              ${esc(initials(x.full_name))}
            </div>

            <h3>${esc(x.full_name)}</h3>

            ${x.school_arm
              ? `<p><strong>School Arm:</strong> ${esc(x.school_arm)}</p>`
              : `<p class="muted">School arm not provided</p>`
            }

            ${x.occupation ? `<p>${esc(x.occupation)}</p>` : ""}
            ${x.city ? `<p>⌖ ${esc(x.city)}</p>` : ""}
            ${x.bio ? `<p class="bio">${esc(x.bio)}</p>` : ""}

            <p class="muted">View profile →</p>
          </article>
        `).join("")
      : '<p class="empty-state">No classmates match that search or school arm.</p>';

    // Load private profile pictures using signed URLs.
    rows.forEach(async x => {
      if (!x.avatar_path) return;

      const url = await signedMediaUrl(x.avatar_path);
      if (!url) return;

      const avatar = document.querySelector(
        `[data-avatar-id="${CSS.escape(x.id)}"]`
      );

      if (avatar) {
        avatar.innerHTML =
          `<img src="${esc(url)}" alt="${esc(x.full_name)}" style="width:100%;height:100%;object-fit:cover;border-radius:50%">`;
      }
    });
  }

  $("directoryGrid").addEventListener("click", e => {
    const card = e.target.closest("[data-member-id]");
    if (card) openMemberProfile(card.dataset.memberId);
  });

  $("directoryGrid").addEventListener("keydown", e => {
    if (e.key !== "Enter" && e.key !== " ") return;

    const card = e.target.closest("[data-member-id]");
    if (!card) return;

    e.preventDefault();
    openMemberProfile(card.dataset.memberId);
  });

  $("directorySearch").addEventListener("input", renderDirectory);
  $("armFilter").addEventListener("change", renderDirectory);

  // Display a selected classmate's profile and approved media.
  async function openMemberProfile(memberId) {
    const member = classmates.find(x => x.id === memberId);
    if (!member) return;

    const view = $("memberProfileView");
    const content = $("memberProfileContent");

    view.hidden = false;
    content.innerHTML = '<p class="muted">Loading profile…</p>';

    view.scrollIntoView({ behavior: "smooth", block: "start" });

    const [avatarUrl, mediaResult] = await Promise.all([
      member.avatar_path
        ? signedMediaUrl(member.avatar_path)
        : Promise.resolve(null),

      client
        .from("member_media")
        .select("id,file_path,media_type,caption,created_at")
        .eq("owner_id", member.id)
        .eq("status", "approved")
        .order("created_at", { ascending: false })
    ]);

    const media = mediaResult.error ? [] : (mediaResult.data || []);

    const mediaWithUrls = await Promise.all(
      media.map(async item => ({
        ...item,
        url: await signedMediaUrl(item.file_path)
      }))
    );

    const avatar = avatarUrl
      ? `<img src="${esc(avatarUrl)}" alt="${esc(member.full_name)}" style="width:110px;height:110px;object-fit:cover;border-radius:50%">`
      : `<div class="person-avatar" style="width:110px;height:110px;font-size:30px">${esc(initials(member.full_name))}</div>`;

    content.innerHTML = `
      <div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap;margin:24px 0">
        ${avatar}
        <div>
          <h2>${esc(member.full_name)}</h2>
          ${member.school_arm
            ? `<p><strong>School Arm:</strong> ${esc(member.school_arm)}</p>`
            : ""
          }
          ${member.occupation ? `<p>${esc(member.occupation)}</p>` : ""}
          ${member.city ? `<p>⌖ ${esc(member.city)}</p>` : ""}
        </div>
      </div>

      ${member.bio
        ? `<div class="panel"><h3>About</h3><p>${esc(member.bio)}</p></div>`
        : ""
      }

      <div style="margin-top:28px">
        <h3>Photos and videos</h3>
        ${
          mediaWithUrls.length
            ? `<div class="memory-grid">
                ${mediaWithUrls.map(item => {
                  if (!item.url) return "";

                  return `
                    <article class="memory-card">
                      ${
                        item.media_type === "video"
                          ? `<video src="${esc(item.url)}" controls playsinline style="width:100%;border-radius:10px"></video>`
                          : `<img src="${esc(item.url)}" alt="${esc(item.caption || "Alumni photo")}" loading="lazy" style="width:100%;border-radius:10px">`
                      }
                      ${item.caption ? `<p>${esc(item.caption)}</p>` : ""}
                      <small class="muted">${date(item.created_at)}</small>
                    </article>
                  `;
                }).join("")}
              </div>`
            : '<p class="muted">No approved photos or videos have been shared yet.</p>'
        }
      </div>
    `;
  }

  $("closeMemberProfile").addEventListener("click", () => {
    $("memberProfileView").hidden = true;
    $("directoryGrid").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  // Upload a member photo or video for organiser review.
  $("memberMediaForm").addEventListener("submit", async e => {
    e.preventDefault();

    const form = e.currentTarget;
    const button = form.querySelector("button");
    const file = $("memberMediaFile").files[0];
    const caption = $("memberMediaCaption").value.trim();

    const problem = validFile(file);

    if (problem) {
      $("memberMediaFeedback").textContent = problem;
      return;
    }

    const mediaType = file.type.startsWith("video/") ? "video" : "image";
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const filePath =
      currentUser.id + "/" + Date.now() + "-" + safeName;

    button.disabled = true;
    button.textContent = "Uploading…";
    $("memberMediaFeedback").textContent = "";

    const { error: uploadError } = await client.storage
      .from("member-media")
      .upload(filePath, file, {
        cacheControl: "3600",
        upsert: false,
        contentType: file.type
      });

    if (uploadError) {
      console.error(uploadError);
      $("memberMediaFeedback").textContent =
        "We couldn't upload your file. Please try again.";
      button.disabled = false;
      button.textContent = "Upload for review ↗";
      return;
    }

    const { error: insertError } = await client
      .from("member_media")
      .insert({
        owner_id: currentUser.id,
        file_path: filePath,
        media_type: mediaType,
        caption: caption || null
      });

    if (insertError) {
      console.error(insertError);

      await client.storage
        .from("member-media")
        .remove([filePath]);

      $("memberMediaFeedback").textContent =
        "The file uploaded, but we couldn't submit it for review. Please try again.";
    } else {
      $("memberMediaFeedback").textContent =
        "Upload successful! Your photo or video has been sent to the organiser for review.";

      form.reset();
    }

    button.disabled = false;
    button.textContent = "Upload for review ↗";
  });

  // Announcements.
  async function loadAnnouncements() {
    const { data, error } = await client
      .from("announcements")
      .select("id,title,body,category,created_at")
      .order("created_at", { ascending: false })
      .limit(40);

    announcements = error ? [] : (data || []);

    $("statAnnouncements").textContent = announcements.length;

    const html = announcements.length
      ? announcements.map(x => `
          <article class="feed-item">
            <div class="feed-meta">
              ${esc(x.category || "General")} · ${date(x.created_at)}
            </div>
            <h4>${esc(x.title)}</h4>
            <p>${esc(x.body)}</p>
          </article>
        `).join("")
      : '<p class="empty-state">No announcements yet. Check back soon.</p>';

    $("homeAnnouncements").innerHTML =
      announcements.slice(0, 3).map(x => `
        <article class="feed-item">
          <div class="feed-meta">
            ${esc(x.category || "General")} · ${date(x.created_at)}
          </div>
          <h4>${esc(x.title)}</h4>
          <p>${esc(x.body)}</p>
        </article>
      `).join("") || '<p class="muted">No updates yet.</p>';

    $("announcementFeed").innerHTML = html;
  }

  // Approved memories.
  async function loadMemories() {
    const { data, error } = await client
      .from("memories")
      .select("id,title,body,created_at,author:alumni_profiles(full_name)")
      .eq("status", "approved")
      .order("created_at", { ascending: false })
      .limit(60);

    memories = error ? [] : (data || []);

    $("statMemories").textContent = memories.length;

    $("memoryFeed").innerHTML = memories.length
      ? memories.map(x => `
          <article class="memory-card">
            <div class="feed-meta">
              ${esc(x.author?.full_name || "SASS 07 alumnus")} · ${date(x.created_at)}
            </div>
            <h3>${esc(x.title)}</h3>
            <p>${esc(x.body)}</p>
          </article>
        `).join("")
      : '<p class="empty-state">No approved memories have been shared yet. Be the first to submit one.</p>';
  }

  // Submit a memory.
  $("memoryForm").addEventListener("submit", async e => {
    e.preventDefault();

    const f = e.currentTarget;
    const button = f.querySelector("button");
    const v = Object.fromEntries(new FormData(f).entries());

    button.disabled = true;
    button.textContent = "Submitting…";

    const { error } = await client
      .from("memories")
      .insert({
        title: v.title.trim(),
        body: v.body.trim(),
        created_by: currentUser.id
      });

    $("memoryFeedback").textContent = error
      ? "We couldn't submit your memory. Please try again."
      : "Your memory has been submitted for organiser review. Thank you for sharing!";

        if (!error) f.reset();
  });

  // Start the dashboard.
  load();

})();
