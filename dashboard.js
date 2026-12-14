(() => {
  const cfg=window.SASS_CONFIG||{},ready=!!(cfg.supabaseUrl&&cfg.supabaseAnonKey&&window.supabase);
  const client=ready?window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey):null;
  const $=id=>document.getElementById(id), esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  let currentUser=null, profile=null, classmates=[], announcements=[], memories=[];
  const date=v=>v?new Date(v).toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"}):"";
  function state(msg){$("accessState").textContent=msg;$("accessState").hidden=false;$("memberApp").hidden=true}
  function go(view){document.querySelectorAll(".app-view").forEach(x=>x.classList.toggle("active",x.id==="view-"+view));document.querySelectorAll(".side-link").forEach(x=>x.classList.toggle("active",x.dataset.view===view));}
  document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>go(b.dataset.view)));
  document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>go(b.dataset.go)));
  $("signOutBtn").onclick=async()=>{if(client)await client.auth.signOut();location.href="portal.html"};
  async function load(){
    if(!ready){state("The alumni portal is in preview mode. Connect your Supabase project in config.js and run the SQL setup before members can sign in.");return}
    const {data:{session},error}=await client.auth.getSession();
    if(error||!session){location.href="portal.html";return}
    currentUser=session.user;
    const {data:p,error:pe}=await client.from("alumni_profiles").select("id,full_name,phone,city,occupation,bio,approval_status").eq("id",currentUser.id).maybeSingle();
    if(pe||!p){state("We couldn't load your membership profile. Please contact an organiser.");return}
    profile=p;
    if(p.approval_status!=="approved"){state(p.approval_status==="rejected"?"Your membership request was not approved. Please contact a reunion organiser.":"Your membership request is still awaiting organiser approval. Once approved, you can access the alumni community.");return}
    $("accessState").hidden=true;$("memberApp").hidden=false;$("memberGreeting").textContent="Hello, "+p.full_name.split(" ")[0];
    const {data:isAdmin}=await client.rpc("is_reunion_admin");if(isAdmin)$("adminLink").hidden=false;
    await Promise.all([loadDirectory(),loadAnnouncements(),loadMemories()]);
  }
  async function loadDirectory(){
    const {data,error}=await client.from("alumni_profiles").select("id,full_name,city,occupation,bio").eq("approval_status","approved").order("full_name");
    if(error){$("directoryGrid").innerHTML='<p class="empty-state">Could not load the class directory.</p>';return}
    classmates=data||[];$("statMembers").textContent=classmates.length;$("directoryCount").textContent=classmates.length+" classmates";
    renderDirectory();
  }
  function renderDirectory(){
    const q=$("directorySearch").value.toLowerCase().trim(),rows=classmates.filter(x=>[x.full_name,x.city,x.occupation,x.bio].join(" ").toLowerCase().includes(q));
    $("directoryGrid").innerHTML=rows.length?rows.map(x=>`<article class="person-card"><div class="person-avatar">${esc((x.full_name||"?").split(/\s+/).map(w=>w[0]).slice(0,2).join("").toUpperCase())}</div><h3>${esc(x.full_name)}</h3>${x.occupation?`<p>${esc(x.occupation)}</p>`:""}${x.city?`<p>⌖ ${esc(x.city)}</p>`:""}${x.bio?`<p class="bio">${esc(x.bio)}</p>`:""}</article>`).join(""):'<p class="empty-state">No classmates match that search.</p>';
  }
  $("directorySearch").addEventListener("input",renderDirectory);
  async function loadAnnouncements(){
    const {data,error}=await client.from("announcements").select("id,title,body,category,created_at").order("created_at",{ascending:false}).limit(40);
    announcements=error?[]:(data||[]);$("statAnnouncements").textContent=announcements.length;
    const html=announcements.length?announcements.map(x=>`<article class="feed-item"><div class="feed-meta">${esc(x.category||"General")} · ${date(x.created_at)}</div><h4>${esc(x.title)}</h4><p>${esc(x.body)}</p></article>`).join(""):'<p class="empty-state">No announcements yet. Check back soon.</p>';
    $("homeAnnouncements").innerHTML=announcements.slice(0,3).map(x=>`<article class="feed-item"><div class="feed-meta">${esc(x.category||"General")} · ${date(x.created_at)}</div><h4>${esc(x.title)}</h4><p>${esc(x.body)}</p></article>`).join("")||'<p class="muted">No updates yet.</p>';
    $("announcementFeed").innerHTML=html;
  }
  async function loadMemories(){
    const {data,error}=await client.from("memories").select("id,title,body,created_at,author:alumni_profiles(full_name)").eq("status","approved").order("created_at",{ascending:false}).limit(60);
    memories=error?[]:(data||[]);$("statMemories").textContent=memories.length;
    $("memoryFeed").innerHTML=memories.length?memories.map(x=>`<article class="memory-card"><div class="feed-meta">${esc(x.author?.full_name||"SASS 07 alumnus")} · ${date(x.created_at)}</div><h3>${esc(x.title)}</h3><p>${esc(x.body)}</p></article>`).join(""):'<p class="empty-state">No approved memories have been shared yet. Be the first to submit one.</p>';
  }
  $("memoryForm").addEventListener("submit",async e=>{
    e.preventDefault();const f=e.currentTarget,button=f.querySelector("button"),v=Object.fromEntries(new FormData(f).entries());button.disabled=true;button.textContent="Submitting…";
    const {error}=await client.from("memories").insert({title:v.title.trim(),body:v.body.trim(),created_by:currentUser.id});
    $("memoryFeedback").textContent=error?"We couldn't submit your memory. Please try again.":"Your memory has been submitted for organiser review. Thank you for sharing!";
    if(!error)f.reset();button.disabled=false;button.textContent="Submit memory for review ↗";
  });
  load();
})();