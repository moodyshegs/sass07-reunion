(() => {
  const config = window.SASS_CONFIG || {};
  const connected = !!(config.supabaseUrl && config.supabaseAnonKey && window.supabase);
  const db = connected ? window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey) : null;
  const localKey = "sass07_rsvps_v1";
  let slide = 0;
  const $ = id => document.getElementById(id);
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const getLocal = () => { try { return JSON.parse(localStorage.getItem(localKey) || "[]"); } catch { return []; } };
  const saveLocal = rows => localStorage.setItem(localKey, JSON.stringify(rows));
  async function getRsvps() {
    if (!db) return getLocal();
    const {data,error}=await db.from("rsvp_roll_call").select("id,name,attendance,created_at").order("created_at",{ascending:false}).limit(100);
    if(error) { console.warn(error); return getLocal(); } return data || [];
  }
  async function renderAttendees() {
    const rows=await getRsvps(), yes=rows.filter(r=>r.attendance==="Yes");
    $("attendeeCount").textContent=yes.length;
    $("attendeeList").innerHTML=yes.length ? yes.map(r=>`<span class="attendee-chip">${escapeHtml(r.name)}</span>`).join("") : '<p class="empty-state">The roll call is waiting for its first names. Be the first to RSVP!</p>';
  }
  $("rsvpForm").addEventListener("submit",async e=>{
    e.preventDefault(); const form=e.currentTarget, button=form.querySelector("button[type=submit]");
    const data=Object.fromEntries(new FormData(form).entries());
    if(data.phone.replace(/\D/g,"").length<7){$("rsvpFeedback").textContent="Please enter a valid phone number.";return;}
    button.disabled=true;button.textContent="Submitting…";
    try {
      if(db) {
        const {error}=await db.from("rsvps").insert([{name:data.name.trim(),phone:data.phone.trim(),email:data.email.trim()||null,attendance:data.attendance,message:data.message.trim()||null}]);
        if(error) throw error;
      } else {
        const rows=getLocal(); rows.unshift({...data,id:Date.now(),created_at:new Date().toISOString()}); saveLocal(rows);
      }
      $("rsvpFeedback").textContent=db?"Thanks! Your RSVP has been received.":"Thanks! Your RSVP is saved on this device. Connect Supabase to share registrations online.";
      form.reset(); await renderAttendees();
    } catch(err) { console.error(err); $("rsvpFeedback").textContent="We couldn't submit your RSVP. Please try again or contact an organiser."; }
    finally {button.disabled=false;button.innerHTML='Submit my RSVP <span>↗</span>';}
  });
  function showSlide(next){slide=(next+3)%3;$("carouselTrack").style.transform=`translateX(-${slide*100}%)`;[...$("carouselDots").children].forEach((d,i)=>d.classList.toggle("active",i===slide));}
  $("prevSlide").addEventListener("click",()=>showSlide(slide-1));$("nextSlide").addEventListener("click",()=>showSlide(slide+1));
  [...$("carouselDots").children].forEach((d,i)=>d.addEventListener("click",()=>showSlide(i)));
  $("menuToggle").addEventListener("click",()=>$("nav").classList.toggle("open"));
  $("nav").querySelectorAll("a").forEach(a=>a.addEventListener("click",()=>$("nav").classList.remove("open")));
  function countdown(){
    const target=new Date("2026-12-27T14:00:00+01:00").getTime(), diff=target-Date.now();
    if(diff<=0){$("countdown").innerHTML="<b>IT'S REUNION TIME!</b>";return;}
    const vals=[Math.floor(diff/86400000),Math.floor(diff/3600000)%24,Math.floor(diff/60000)%60,Math.floor(diff/1000)%60];
    ["days","hours","minutes","seconds"].forEach((id,i)=>$(id).textContent=String(vals[i]).padStart(2,"0"));
  }
  countdown();setInterval(countdown,1000);renderAttendees();
  if(!connected) console.info("SASS 07 is running in local demo mode. Configure Supabase for shared online registrations.");
})();
