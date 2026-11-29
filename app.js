import {initializeApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,onAuthStateChanged,createUserWithEmailAndPassword,signInWithEmailAndPassword,signOut}
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {getFirestore,doc,setDoc,getDoc,getDocs,collection,query,where,addDoc,updateDoc,serverTimestamp}
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {firebaseConfig,OWNER} from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app), db = getFirestore(app);
const $ = s => document.querySelector(s), view = $("#view");
let me = null, myProfile = null;

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const norm = s => s.trim().toLowerCase().replace(/\s+/g, " ");
const parseSkills = t => [...new Set(t.split(",").map(norm).filter(Boolean))];
const tags = (a, c) => (a || []).map(s => `<span class="tag ${c}">${esc(s)}</span>`).join("") || `<span class="mute">none</span>`;
function toast(m){const t=$("#toast");t.textContent=m;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),2500)}

/* ---------- Reciprocal matching algorithm ---------- */
function computeMatches(mine, others){
  const res = [];
  for (const u of others){
    const iTeach = mine.teach.filter(s => u.learn.includes(s));   // what I can teach them
    const theyTeach = u.teach.filter(s => mine.learn.includes(s)); // what they can teach me
    if (!theyTeach.length) continue;
    const reciprocal = iTeach.length > 0;
    res.push({user:u, iTeach, theyTeach, reciprocal, score:(reciprocal ? 100 : 0) + theyTeach.length + iTeach.length});
  }
  return res.sort((a,b) => b.score - a.score);
}

/* ---------- Data helpers ---------- */
const loadProfile = async uid => { const s = await getDoc(doc(db,"users",uid)); return s.exists() ? s.data() : null; };
const loadOthers = async () => (await getDocs(collection(db,"users"))).docs.map(d => ({uid:d.id,...d.data()})).filter(u => u.uid !== me.uid);

/* ---------- Nav / auth ---------- */
function renderNav(){
  $("#nav").innerHTML = me
    ? `<a href="#explore">Explore</a><a href="#matches">Matches</a><a href="#dashboard">Dashboard</a><a href="#profile">Profile</a><button id="out">Logout</button>`
    : `<a href="#home">Home</a><a href="#auth">Login / Register</a>`;
  const o = $("#out"); if (o) o.onclick = () => signOut(auth);
}
$("#footer").textContent = `${OWNER.name} · Scholar No. ${OWNER.scholar} · ${OWNER.course}`;

onAuthStateChanged(auth, async u => {
  me = u; myProfile = u ? await loadProfile(u.uid) : null;
  renderNav();
  if (!u) location.hash = "#home";
  else if (!myProfile) location.hash = "#profile";
  else if (["", "#home", "#auth"].includes(location.hash)) location.hash = "#dashboard";
  route();
});
window.addEventListener("hashchange", route);

function route(){
  const p = (location.hash || "#home").slice(1);
  const guarded = ["explore","matches","dashboard","profile"];
  if (guarded.includes(p) && !me) return pages.auth();
  if (me && !myProfile && p !== "profile") return pages.profile();
  (pages[p] || pages.home)();
}

/* ---------- Pages ---------- */
const pages = {
  home(){
    view.innerHTML = `
    <section class="card hero">
      <h1>Skill<span style="color:var(--brand)">Swap</span></h1>
      <p>Teach what you know. Learn what you want. No fees – just students helping students.</p>
      <p><span class="badge">${esc(OWNER.name)}</span><span class="badge">Scholar No. ${esc(OWNER.scholar)}</span><span class="badge">${esc(OWNER.course)}</span></p>
      <a class="btn" href="#auth">Get started</a>
    </section>
    <h2>How it works</h2>
    <div class="steps">
      <div class="card"><b>1. Register</b><br>Create your account and profile.</div>
      <div class="card"><b>2. List skills</b><br>Add skills you can teach and want to learn.</div>
      <div class="card"><b>3. Get matched</b><br>Our algorithm finds students who complement you.</div>
      <div class="card"><b>4. Exchange</b><br>Send a request, accept, and start swapping knowledge.</div>
    </div>
    <div class="card"><b>Example:</b> A teaches C Programming and wants AutoCAD. B teaches AutoCAD and wants C Programming. <span class="pill">Perfect match</span></div>`;
  },

  auth(mode = "login"){
    const reg = mode === "register";
    view.innerHTML = `<div class="card narrow"><h2>${reg ? "Create account" : "Login"}</h2>
      <label>Email</label><input id="em" type="email" autocomplete="email">
      <label>Password (min 6 chars)</label><input id="pw" type="password" autocomplete="${reg ? "new-password" : "current-password"}">
      <button class="btn" id="go">${reg ? "Register" : "Login"}</button>
      <p class="mute">${reg ? "Have an account?" : "New here?"} <a href="#" id="sw">${reg ? "Login" : "Register"}</a></p></div>`;
    $("#sw").onclick = e => { e.preventDefault(); pages.auth(reg ? "login" : "register"); };
    $("#go").onclick = async () => {
      try {
        const fn = reg ? createUserWithEmailAndPassword : signInWithEmailAndPassword;
        await fn(auth, $("#em").value.trim(), $("#pw").value);
      } catch (e) { toast(e.code ? e.code.replace("auth/","").replace(/-/g," ") : e.message); }
    };
  },

  profile(){
    const p = myProfile || {name:"",dept:"",teach:[],learn:[]};
    view.innerHTML = `<div class="card narrow"><h2>${myProfile ? "My profile" : "Complete your profile"}</h2>
      <label>Name</label><input id="nm" value="${esc(p.name)}">
      <label>Department</label><input id="dp" value="${esc(p.dept)}" placeholder="e.g. ECE">
      <label>Skills I can teach (comma separated)</label><input id="te" value="${esc(p.teach.join(", "))}" placeholder="C Programming, Photoshop">
      <label>Skills I want to learn (comma separated)</label><input id="le" value="${esc(p.learn.join(", "))}" placeholder="AutoCAD, Python">
      <button class="btn" id="sv">Save</button></div>`;
    $("#sv").onclick = async () => {
      const data = {name:$("#nm").value.trim(), dept:$("#dp").value.trim(), teach:parseSkills($("#te").value), learn:parseSkills($("#le").value)};
      if (!data.name || !data.dept) return toast("Name and department are required");
      if (!data.teach.length || !data.learn.length) return toast("Add at least one skill to teach and one to learn");
      try { await setDoc(doc(db,"users",me.uid), {...data, email:me.email}); myProfile = data; toast("Profile saved"); location.hash = "#matches"; }
      catch (e) { toast("Save failed: " + e.code); }
    };
  },

  async explore(){
    view.innerHTML = `<h2>Explore skills</h2><input id="q" placeholder="Search a skill, name or department…"><div id="list" class="grid">Loading…</div>`;
    const all = await loadOthers();
    const draw = () => {
      const q = norm($("#q").value);
      const f = all.filter(u => !q || [u.name,u.dept,...u.teach,...u.learn].some(x => norm(x).includes(q)));
      $("#list").innerHTML = f.map(u => card(u)).join("") || `<p class="mute">No students found yet.</p>`;
      bindRequest(f);
    };
    $("#q").oninput = draw; draw();
  },

  async matches(){
    view.innerHTML = `<h2>Your matches</h2><div id="list" class="grid">Finding matches…</div>`;
    const ms = computeMatches(myProfile, await loadOthers());
    $("#list").innerHTML = ms.map(m => card(m.user, m)).join("") ||
      `<p class="mute">No matches yet. Add more skills or check back when more students join.</p>`;
    bindRequest(ms.map(m => m.user), ms);
  },

  async dashboard(){
    view.innerHTML = `<h2>Dashboard</h2><div id="d">Loading…</div>`;
    const get = async f => (await getDocs(query(collection(db,"requests"), where(f,"==",me.uid)))).docs.map(d => ({id:d.id,...d.data()}));
    const [inc, out] = await Promise.all([get("to"), get("from")]);
    const accepted = [...inc, ...out].filter(r => r.status === "accepted");
    const line = (r, who) => `<div class="card"><b>${esc(who)}</b> <span class="pill ${r.status}">${r.status}</span>
      <div class="mute">${r.from === me.uid ? "You teach" : "They teach"} <b>${esc(r.offer)}</b> · ${r.from === me.uid ? "They teach you" : "You teach"} <b>${esc(r.want)}</b></div>`;
    const incHtml = inc.map(r => line(r, r.fromName) + (r.status === "pending"
      ? `<div class="row"><button class="btn ok" data-a="accepted" data-id="${r.id}">Accept</button><button class="btn bad" data-a="rejected" data-id="${r.id}">Reject</button></div>` : "") + `</div>`).join("");
    $("#d").innerHTML = `
      <div class="steps"><div class="card"><h3>${inc.length}</h3>Received</div><div class="card"><h3>${out.length}</h3>Sent</div><div class="card"><h3>${accepted.length}</h3>Accepted exchanges</div></div>
      <h3>Received requests</h3>${incHtml || `<p class="mute">None yet.</p>`}
      <h3>Sent requests</h3>${out.map(r => line(r, r.toName) + "</div>").join("") || `<p class="mute">None yet.</p>`}
      <h3>Active exchanges</h3>${accepted.map(r => line(r, r.from === me.uid ? r.toName : r.fromName) + `<div class="mute">Contact: ${esc(r.from === me.uid ? r.toEmail : r.fromEmail)}</div></div>`).join("") || `<p class="mute">None yet.</p>`}`;
    document.querySelectorAll("[data-a]").forEach(b => b.onclick = async () => {
      try { await updateDoc(doc(db,"requests",b.dataset.id), {status:b.dataset.a}); toast("Request " + b.dataset.a); pages.dashboard(); }
      catch (e) { toast("Failed: " + e.code); }
    });
  }
};

/* ---------- Shared UI ---------- */
function card(u, m){
  const badge = m ? `<span class="pill ${m.reciprocal ? "" : "one"}">${m.reciprocal ? "Perfect match" : "Can teach you"}</span>` : "";
  const why = m ? `<div class="mute">${m.reciprocal ? `You teach <b>${esc(m.iTeach.join(", "))}</b> ⇄ they teach <b>${esc(m.theyTeach.join(", "))}</b>` : `They teach <b>${esc(m.theyTeach.join(", "))}</b>`}</div>` : "";
  return `<div class="card ${m && m.reciprocal ? "perfect" : ""}"><b>${esc(u.name)}</b> <span class="mute">· ${esc(u.dept)}</span> ${badge}
    <div>Teaches: ${tags(u.teach,"t")}</div><div>Wants: ${tags(u.learn,"l")}</div>${why}
    <div class="row"><button class="btn" data-req="${u.uid}">Request exchange</button></div></div>`;
}

function bindRequest(users, ms){
  document.querySelectorAll("[data-req]").forEach(b => b.onclick = async () => {
    const u = users.find(x => x.uid === b.dataset.req);
    const m = ms && ms.find(x => x.user.uid === u.uid);
    const want = m ? m.theyTeach[0] : u.teach.find(s => myProfile.learn.includes(s)) || u.teach[0];
    const offer = m && m.iTeach.length ? m.iTeach[0] : myProfile.teach[0];
    try {
      const dup = await getDocs(query(collection(db,"requests"), where("from","==",me.uid)));
      if (dup.docs.some(d => d.data().to === u.uid && d.data().status === "pending")) return toast("Request already pending");
      await addDoc(collection(db,"requests"), {from:me.uid, to:u.uid, fromName:myProfile.name, toName:u.name,
        fromEmail:me.email, toEmail:u.email || "", offer, want, status:"pending", createdAt:serverTimestamp()});
      toast("Request sent to " + u.name);
    } catch (e) { toast("Failed: " + e.code); }
  });
}
