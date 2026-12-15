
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

  let members = [], posts = [], memberMedia = [], galleryItems = [];

  function state(msg) {
    $("adminAccessState").textContent = msg;
    $("adminAccessState").hidden = false;
    $("adminApp").hidden = true;
  }

  function go(view) {
    document.querySelectorAll(".app-view").forEach(x =>
      x.classList.toggle("active", x.id === "view-" + view)
    );

    document.querySelectorAll(".side-link").forEach(x =>
      x.classList.toggle("active", x.dataset.view === view)
    );

    if (view === "media") loadMemberMedia();
    if (view === "gallery") loadHomepageGallery();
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

  const date = v => v
    ? new Date(v).toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric"
      })
    : "";

  async function init() {
    if (!ready) {
      state("Connect Supabase and run the database setup before using organiser tools.");
      return;
    }

    const { data: { session } } = await client.auth.getSession();

    if (!session) {
      location.href = "portal.html";
      return;
    }

    const { data: isAdmin, error } =
      await client.rpc("is_reunion_admin");

    if (error || !isAdmin) {
      state("This account does not have organiser access. Sign in with an approved organiser account.");
      return;
    }

    $("adminAccessState").hidden = true;
    $("adminApp").hidden = false;

    const { data: profile } = await client
      .from("alumni_profiles")
      .select("full_name")
      .eq("id", session.user.id)
      .maybeSingle();

    $("adminGreeting").textContent =
      "Organiser · " + (profile?.full_name || session.user.email);

    await Promise.all([
      loadMembers(),
      loadPosts()
    ]);
  }

  // MEMBERSHIP MANAGEMENT

  async function loadMembers() {
    const { data, error } = await client
      .from("alumni_profiles")
      .select("id,full_name,phone,city,occupation,school_arm,approval_status,created_at")
      .order("created_at", { ascending: false });

    if (error) {
      $("membersTable").textContent = "Unable to load members.";
      console.error(error);
      return;
    }

    const profiles = data || [];
    const ids = profiles.map(x => x.id);

    let emailMap = {};

    if (ids.length) {
      const { data: emails, error: emailError } =
        await client.rpc("get_member_emails");

      if (!emailError && emails) {
        emails.forEach(x => {
          emailMap[x.id] = x.email;
        });
      }
    }

    members = profiles.map(x => ({
      ...x,
      email: emailMap[x.id] || ""
    }));

    const pending = members.filter(
      x => x.approval_status === "pending"
    );

    const approved = members.filter(
      x => x.approval_status === "approved"
    );

    $("pendingCount").textContent = pending.length;
    $("approvedCount").textContent = approved.length;

    $("recentRequests").innerHTML =
      table(pending.slice(0, 5), false);

    renderMembers();
  }

  function table(rows, actions = true) {
    if (!rows.length) {
      return '<div class="empty-state">No membership records in this view.</div>';
    }

    return `
      <table class="data-table">
        <thead>
          <tr>
            <th>Name</th>
            <th>School Arm</th>
            <th>Email</th>
            <th>Phone</th>
            <th>Joined</th>
            <th>Status</th>
            ${actions ? "<th>Action</th>" : ""}
          </tr>
        </thead>

        <tbody>
          ${rows.map(x => `
            <tr>
              <td>
                <b>${esc(x.full_name)}</b><br>
                <span class="muted">
                  ${esc([x.occupation, x.city].filter(Boolean).join(" · "))}
                </span>
              </td>

              <td>
                ${x.school_arm
                  ? `<b>Arm ${esc(x.school_arm)}</b>`
                  : '<span class="muted">Not provided</span>'
                }
              </td>

              <td>${esc(x.email || "Not available")}</td>
              <td>${esc(x.phone)}</td>
              <td>${date(x.created_at)}</td>

              <td>
                <span class="status-pill ${esc(x.approval_status)}">
                  ${esc(x.approval_status)}
                </span>
              </td>

              ${actions ? `
                <td>
                  <div class="action-row">
                    ${x.approval_status === "rejected"
                      ? `<button class="mini-btn reject" data-delete-member="${x.id}">Delete permanently</button>`
                      : `
                        ${x.approval_status !== "approved"
                          ? `<button class="mini-btn" data-member="${x.id}" data-status="approved">Approve</button>`
                          : ""
                        }

                        <button class="mini-btn reject" data-member="${x.id}" data-status="rejected">Reject</button>
                      `
                    }
                  </div>
                </td>
              ` : ""}
            </tr>
          `).join("")}
        </tbody>
      </table>
    `;
  }

  function renderMembers() {
    const q = $("memberSearch").value.toLowerCase().trim();
    const filter = $("memberFilter").value;

    const rows = members.filter(x => {
      const matchesFilter =
        filter === "all"
          ? x.approval_status !== "rejected"
          : x.approval_status === filter;

      const searchable = [
        x.full_name,
        x.email,
        x.phone,
        x.city,
        x.occupation,
        x.school_arm,
        x.school_arm ? "arm " + x.school_arm : ""
      ].join(" ").toLowerCase();

      return matchesFilter && searchable.includes(q);
    });

    $("membersTable").innerHTML = table(rows, true);

    $("membersTable")
      .querySelectorAll("[data-member]")
      .forEach(b => {
        b.onclick = () =>
          updateMember(b.dataset.member, b.dataset.status);
      });

    $("membersTable")
      .querySelectorAll("[data-delete-member]")
      .forEach(b => {
        b.onclick = () =>
          deleteRejectedMember(b.dataset.deleteMember);
      });
  }

  $("memberSearch").addEventListener("input", renderMembers);
  $("memberFilter").addEventListener("change", renderMembers);

  async function updateMember(id, status) {
    const action = status === "approved"
      ? "approve this classmate"
      : "reject this request";

    if (!confirm("Are you sure you want to " + action + "?")) return;

    const { error } = await client
      .from("alumni_profiles")
      .update({ approval_status: status })
      .eq("id", id);

    if (error) {
      alert("Could not update membership. Check your database permissions.");
      return;
    }

    await loadMembers();
  }

  async function deleteRejectedMember(id) {
    const member = members.find(x => x.id === id);

    if (!member || member.approval_status !== "rejected") return;

    const confirmed = confirm(
      "Permanently delete " + member.full_name +
      " from the membership records? This cannot be undone."
    );

    if (!confirmed) return;

    const { error } = await client
      .from("alumni_profiles")
      .delete()
      .eq("id", id)
      .eq("approval_status", "rejected");

    if (error) {
      console.error(error);
      alert("Could not delete this record. Please check database permissions or related records.");
      return;
    }

    alert("Rejected membership record deleted successfully.");

    await loadMembers();
  }

  // MEMORY MODERATION

  async function loadPosts() {
    const { data, error } = await client
      .from("memories")
      .select("id,title,body,status,created_at,author:alumni_profiles(full_name)")
      .order("created_at", { ascending: false });

    if (error) {
      $("moderationList").textContent = "Unable to load memories.";
      return;
    }

    posts = data || [];

    $("pendingMemoryCount").textContent =
      posts.filter(x => x.status === "pending").length;

    renderPosts();
  }

  function renderPosts() {
    const f = $("memoryFilter").value;
    const rows = posts.filter(x => f === "all" || x.status === f);

    $("moderationList").innerHTML = rows.length
      ? rows.map(x => `
          <article class="moderation-card">
            <div class="feed-meta">
              ${esc(x.author?.full_name || "Alumni member")}
              · ${date(x.created_at)}
              · <span class="status-pill ${esc(x.status)}">
                  ${esc(x.status)}
                </span>
            </div>

            <h3>${esc(x.title)}</h3>
            <p>${esc(x.body)}</p>

            <div class="action-row">
              ${x.status !== "approved"
                ? `<button class="mini-btn" data-post="${x.id}" data-status="approved">Publish</button>`
                : ""
              }

              ${x.status !== "rejected"
                ? `<button class="mini-btn reject" data-post="${x.id}" data-status="rejected">Reject</button>`
                : ""
              }
            </div>
          </article>
        `).join("")
      : '<div class="empty-state">No memories in this category.</div>';

    $("moderationList")
      .querySelectorAll("[data-post]")
      .forEach(b => {
        b.onclick = () =>
          updatePost(b.dataset.post, b.dataset.status);
      });
  }

  $("memoryFilter").addEventListener("change", renderPosts);

  async function updatePost(id, status) {
    const { error } = await client
      .from("memories")
      .update({ status })
      .eq("id", id);

    if (error) {
      alert("Could not update memory status. Check database permissions.");
      return;
    }

    await loadPosts();
  }

  // MEMBER PHOTO AND VIDEO REVIEW

  async function loadMemberMedia() {
    const container = $("memberMediaList");

    container.innerHTML =
      '<div class="empty-state">Loading member submissions…</div>';

    const { data, error } = await client
      .from("member_media")
      .select("id,owner_id,file_path,media_type,caption,status,created_at")
      .order("created_at", { ascending: false });

    if (error) {
      console.error(error);
      container.innerHTML =
        '<div class="empty-state">Unable to load member media. Please check your database permissions.</div>';
      return;
    }

    const records = data || [];
    const ownerIds = [...new Set(records.map(x => x.owner_id))];

    let profileMap = {};

    if (ownerIds.length) {
      const { data: profiles, error: profileError } = await client
        .from("alumni_profiles")
        .select("id,full_name,school_arm")
        .in("id", ownerIds);

      if (!profileError && profiles) {
        profiles.forEach(p => {
          profileMap[p.id] = p;
        });
      }
    }

    const mediaWithDetails = await Promise.all(
      records.map(async item => {
        const { data: signed, error: signedError } = await client
          .storage
          .from("member-media")
          .createSignedUrl(item.file_path, 3600);

        return {
          ...item,
          profile: profileMap[item.owner_id] || {},
          mediaUrl: signedError ? "" : signed?.signedUrl || ""
        };
      })
    );

    memberMedia = mediaWithDetails;
    renderMemberMedia();
  }

  function renderMemberMedia() {
    const filter = $("mediaFilter").value;

    const rows = memberMedia.filter(x =>
      filter === "all" || x.status === filter
    );

    const container = $("memberMediaList");

    if (!rows.length) {
      container.innerHTML =
        '<div class="empty-state">There are no submissions in this category.</div>';
      return;
    }

    container.innerHTML = rows.map(x => {
      let preview = "";

      if (!x.mediaUrl) {
        preview = '<div class="empty-state">Preview unavailable. Check storage access.</div>';
      } else if (x.media_type === "video") {
        preview = `
          <video controls playsinline preload="metadata"
            style="width:100%;max-height:380px;border-radius:12px;background:#111;">
            <source src="${esc(x.mediaUrl)}">
            Your browser does not support video playback.
          </video>
        `;
      } else {
        preview = `
          <img src="${esc(x.mediaUrl)}"
            alt="Member submission"
            loading="lazy"
            style="width:100%;max-height:380px;object-fit:contain;border-radius:12px;background:#111;">
        `;
      }

      return `
        <article class="moderation-card" style="margin-bottom:20px;">

          <div class="feed-meta">
            <strong>${esc(x.profile.full_name || "Alumni member")}</strong>
            ${x.profile.school_arm
              ? ` · Arm ${esc(x.profile.school_arm)}`
              : ""
            }
            · ${date(x.created_at)}
          </div>

          <div style="margin:15px 0;">
            ${preview}
          </div>

          <p>${esc(x.caption || "No caption provided.")}</p>

          <div style="margin:12px 0;">
            <span class="status-pill ${esc(x.status)}">
              ${esc(x.status)}
            </span>
            <span class="muted">
              · ${esc(x.media_type)}
            </span>
          </div>

          <div class="action-row">
            ${x.status !== "approved"
              ? `<button class="mini-btn" data-media="${x.id}" data-status="approved">Approve</button>`
              : ""
            }

            ${x.status !== "rejected"
              ? `<button class="mini-btn reject" data-media="${x.id}" data-status="rejected">Reject</button>`
              : ""
            }
          </div>

        </article>
      `;
    }).join("");

    container.querySelectorAll("[data-media]").forEach(button => {
      button.onclick = () =>
        updateMemberMedia(button.dataset.media, button.dataset.status);
    });
  }

  $("mediaFilter").addEventListener("change", renderMemberMedia);

  async function updateMemberMedia(id, status) {
    const action = status === "approved" ? "approve" : "reject";

    if (!confirm("Are you sure you want to " + action + " this submission?")) {
      return;
    }

    const { error } = await client
      .from("member_media")
      .update({ status })
      .eq("id", id);

    if (error) {
      console.error(error);
      alert("Could not update this submission. Please check the database permissions.");
      return;
    }

    await loadMemberMedia();
  }

  // HOMEPAGE GALLERY MULTIPLE UPLOAD

  const galleryForm = $("galleryUploadForm");

  galleryForm.addEventListener("submit", async e => {
    e.preventDefault();

    const files = Array.from($("galleryFile").files);
    const title = $("galleryTitle").value.trim();
    const caption = $("galleryCaption").value.trim();
    const feedback = $("galleryFeedback");
    const button = galleryForm.querySelector('button[type="submit"]');

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif",
      "video/mp4",
      "video/webm",
      "video/quicktime"
    ];

    if (!files.length) {
      feedback.textContent = "Please select at least one picture or video.";
      return;
    }

    if (!title) {
      feedback.textContent = "Please enter a title.";
      return;
    }

    const invalidFile = files.find(file =>
      !allowedTypes.includes(file.type) ||
      file.size > 50 * 1024 * 1024
    );

    if (invalidFile) {
      feedback.textContent =
        invalidFile.size > 50 * 1024 * 1024
          ? invalidFile.name + " is larger than 50 MB."
          : invalidFile.name + " has an unsupported file type.";
      return;
    }

    const { data: { session } } = await client.auth.getSession();

    if (!session) {
      feedback.textContent = "Your session has expired. Please sign in again.";
      return;
    }

    button.disabled = true;

    let successful = 0;
    let failed = 0;

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];

        button.textContent =
          "Uploading " + (i + 1) + " of " + files.length + "…";

        feedback.textContent =
          "Please wait. Uploading " + file.name + "...";

        const originalName = file.name
          .split(".")
          .slice(0, -1)
          .join(".")
          .replace(/[^a-zA-Z0-9_-]/g, "-")
          .slice(0, 60) || "gallery";

        const extension = file.name.includes(".")
          ? file.name.split(".").pop().toLowerCase()
          : "file";

        const filePath =
          session.user.id + "/" + Date.now() + "-" + i + "-" +
          originalName + "." + extension;

        const mediaType = file.type.startsWith("video/")
          ? "video"
          : "image";

        try {
          const { error: uploadError } = await client
            .storage
            .from("reunion-gallery")
            .upload(filePath, file, {
              cacheControl: "3600",
              upsert: false,
              contentType: file.type
            });

          if (uploadError) throw uploadError;

          const { error: insertError } = await client
            .from("homepage_gallery")
            .insert({
              title,
              caption,
              file_path: filePath,
              media_type: mediaType,
              status: "published",
              created_by: session.user.id
            });

          if (insertError) {
            await client.storage
              .from("reunion-gallery")
              .remove([filePath]);

            throw insertError;
          }

          successful++;

        } catch (error) {
          console.error("Failed to upload " + file.name, error);
          failed++;
        }
      }

      feedback.textContent =
        successful + " file(s) uploaded successfully. " +
        (failed ? failed + " file(s) failed to upload." : "");

      if (successful > 0) {
        galleryForm.reset();
        await loadHomepageGallery();
      }

    } finally {
      button.disabled = false;
      button.textContent = "Upload to homepage gallery ↗";
    }
  });

  // LOAD AND MANAGE HOMEPAGE GALLERY

  async function loadHomepageGallery() {
    const container = $("homepageGalleryList");

    container.innerHTML =
      '<div class="empty-state">Loading gallery items…</div>';

    const { data, error } = await client
      .from("homepage_gallery")
      .select("id,title,caption,file_path,media_type,status,created_at")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Gallery loading error:", error);
      container.innerHTML =
        '<div class="empty-state">Unable to load gallery items. Please check your database permissions.</div>';
      return;
    }

    galleryItems = data || [];
    renderHomepageGallery();
  }

  function renderHomepageGallery() {
    const filter = $("galleryFilter").value;

    const rows = galleryItems.filter(x =>
      filter === "all" || x.status === filter
    );

    const container = $("homepageGalleryList");

    if (!rows.length) {
      container.innerHTML =
        '<div class="empty-state">There are no gallery items in this category yet.</div>';
      return;
    }

    container.innerHTML = rows.map(x => {
            const { data: publicUrl } = client.storage
        .from("reunion-gallery")
        .getPublicUrl(x.file_path);

      const mediaUrl = publicUrl?.publicUrl || "";

      const preview = x.media_type === "video"
        ? `
          <video controls playsinline preload="metadata"
            style="width:100%;max-height:300px;background:#111;border-radius:12px;">
            <source src="${esc(mediaUrl)}">
          </video>
        `
        : `
          <img src="${esc(mediaUrl)}"
            alt="${esc(x.title)}"
            loading="lazy"
            style="width:100%;max-height:300px;object-fit:contain;background:#111;border-radius:12px;">
        `;

      return `
        <article class="moderation-card" style="margin-bottom:20px;">
          <div style="margin-bottom:12px;">
            ${preview}
          </div>

          <h3>${esc(x.title)}</h3>
          <p>${esc(x.caption || "")}</p>

          <div style="margin:12px 0;">
            <span class="status-pill ${esc(x.status)}">
              ${esc(x.status)}
            </span>
            <span class="muted"> · ${esc(x.media_type)}</span>
          </div>

          <div class="action-row">
            <button class="mini-btn"
              data-gallery-status="${x.id}"
              data-status="${x.status === "published" ? "hidden" : "published"}">
              ${x.status === "published" ? "Hide" : "Publish"}
            </button>

            <button class="mini-btn reject"
              data-gallery-delete="${x.id}">
              Delete permanently
            </button>
          </div>
        </article>
      `;
    }).join("");

    container.querySelectorAll("[data-gallery-status]").forEach(button => {
      button.onclick = () => updateGalleryStatus(
        button.dataset.galleryStatus,
        button.dataset.status
      );
    });

    container.querySelectorAll("[data-gallery-delete]").forEach(button => {
      button.onclick = () => deleteGalleryItem(
        button.dataset.galleryDelete
      );
    });
  }

  $("galleryFilter").addEventListener("change", renderHomepageGallery);

  async function updateGalleryStatus(id, status) {
    const { error } = await client
      .from("homepage_gallery")
      .update({ status })
      .eq("id", id);

    if (error) {
      console.error(error);
      alert("Could not update gallery item.");
      return;
    }

    await loadHomepageGallery();
  }

  async function deleteGalleryItem(id) {
    const item = galleryItems.find(x => x.id === id);

    if (!item) return;

    if (!confirm("Permanently delete this gallery item? This cannot be undone.")) {
      return;
    }

    const { error: deleteError } = await client
      .from("homepage_gallery")
      .delete()
      .eq("id", id);

    if (deleteError) {
      console.error(deleteError);
      alert("Could not delete this gallery item. Check database permissions.");
      return;
    }

    const { error: storageError } = await client
      .storage
      .from("reunion-gallery")
      .remove([item.file_path]);

    if (storageError) {
      console.error("Storage deletion error:", storageError);
      alert("Gallery record deleted, but the stored file could not be removed.");
    } else {
      alert("Gallery item deleted successfully.");
    }

    await loadHomepageGallery();
  }

  // ANNOUNCEMENT PUBLISHING

  $("announcementForm").addEventListener("submit", async event => {
    event.preventDefault();

    const form = event.currentTarget;
    const feedback = $("announcementFeedback");
    const button = form.querySelector('button[type="submit"]');

    const formData = new FormData(form);

    const title = String(formData.get("title") || "").trim();
    const body = String(formData.get("body") || "").trim();
    const category = String(formData.get("category") || "General");

    if (!title || !body) {
      feedback.textContent = "Please complete the title and details.";
      return;
    }

    button.disabled = true;
    button.textContent = "Publishing...";

    try {
      const { data: { session } } = await client.auth.getSession();

      if (!session) {
        feedback.textContent = "Your session has expired. Please sign in again.";
        return;
      }

      const { error } = await client
        .from("announcements")
        .insert({
          title,
          body,
          category,
          created_by: session.user.id
        });

      if (error) {
        console.error(error);
        feedback.textContent = "Could not publish announcement. Please check database permissions.";
        return;
      }

      form.reset();
      feedback.textContent = "Announcement published successfully.";

    } finally {
      button.disabled = false;
      button.textContent = "Publish announcement ↗";
    }
  });

  // START ORGANISER DASHBOARD

  init().catch(error => {
    console.error("Organiser dashboard error:", error);
    state("Something went wrong while loading the organiser dashboard. Please refresh and try again.");
  });

})();
