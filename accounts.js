"use strict";
const byId = id => document.getElementById(id);
const bytes = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
const base64 = data => Array.from(new Uint8Array(data)).reduce((parts, value) => parts + String.fromCharCode(value), "");
const encode = data => btoa(base64(data));
const utf8 = new TextEncoder();
const sessionKey = "ignition.session";
async function passwordKey(password, salt) {
  const material = await crypto.subtle.importKey("raw", utf8.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2", salt:bytes(salt), iterations:600000, hash:"SHA-256"}, material, {name:"AES-GCM", length:256}, true, ["encrypt","decrypt"]);
}
async function seal(key, value, label) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({name:"AES-GCM", iv, additionalData:utf8.encode(label)}, key, utf8.encode(value));
  return encode(iv) + "." + encode(data);
}
async function unseal(key, value, label) {
  const [iv, data] = value.split(".");
  return new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM", iv:bytes(iv), additionalData:utf8.encode(label)}, key, bytes(data)));
}
const activity = {
  cache: new Map(), user:null, prefix:"", pending:Promise.resolve(), writing:0,
  async open() {
    const session = JSON.parse(sessionStorage.getItem(sessionKey));
    if (!session) return;
    this.user = JSON.parse(localStorage.getItem("account/" + session.login));
    this.key = await crypto.subtle.importKey("raw", bytes(session.secret), "AES-GCM", false, ["encrypt","decrypt"]);
    this.prefix = "activity/" + this.user.id + "/";
    for (const full of Object.keys(localStorage).filter(k => k.startsWith(this.prefix))) {
      this.cache.set(full.slice(this.prefix.length), await unseal(this.key, localStorage.getItem(full), full));
    }
  },
  keys() { return this.user ? [...this.cache.keys()] : Object.keys(localStorage); },
  getItem(k) { return this.user ? this.cache.get(k) : localStorage.getItem(k); },
  setItem(k,v) { this.write(k,v); },
  removeItem(k) { this.write(k,null); },
  write(k,v) {
    if (!this.user) { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k,v); return; }
    if (v === null) this.cache.delete(k); else this.cache.set(k,v);
    const full = this.prefix + k;
    this.writing++;
    this.pending = this.pending.then(async () => {
      if (v === null) localStorage.removeItem(full);
      else localStorage.setItem(full, await seal(this.key,v,full));
    }).catch(() => alert("This change could not be saved. Check available browser storage.")).finally(() => this.writing--);
  }
};
window.addEventListener("beforeunload", e => { if (activity.writing) { e.preventDefault(); e.returnValue = ""; } });
window.addEventListener("storage", async event => {
  if (activity.user && event.key?.startsWith(activity.prefix)) {
    const k = event.key.slice(activity.prefix.length);
    const value = event.newValue === null ? null : await unseal(activity.key,event.newValue,event.key);
    if (localStorage.getItem(event.key) !== event.newValue) return;
    if (value === null) activity.cache.delete(k); else activity.cache.set(k,value);
  }
  window.dispatchEvent(new Event("activity-refresh"));
});
function renderAccount() {
  const user = activity.user;
  byId("identity").textContent = user ? user.name + " · Joined " + new Date(user.created).toLocaleDateString() : "Guest profile · Create a password-protected account on this browser.";
  for (const id of ["login-form","registration"]) byId(id).hidden = Boolean(user);
  byId("sign-out").hidden = !user;
}
function setupAccount() {
  renderAccount();
  for (const creating of [false,true]) {
    const form = byId(creating ? "register-form" : "login-form");
    form.onsubmit = async event => {
      event.preventDefault();
      const name = form.elements.login.value.trim();
      const login = name.toLowerCase();
      const message = byId("account-message");
      if (!login) { message.textContent = "Enter a username."; return; }
      const btn = form.querySelector("button");
      btn.disabled = true;
      try {
        const slot = "account/" + login;
        let user = JSON.parse(localStorage.getItem(slot));
        if (creating && user) throw new Error("That username is already taken.");
        if (!creating && !user) throw new Error("Check your username and password.");
        if (creating) user = {name, id:crypto.randomUUID(), created:Date.now(), salt:encode(crypto.getRandomValues(new Uint8Array(16)))};
        const key = await passwordKey(form.elements.password.value, user.salt);
        if (creating) {
          user.proof = await seal(key,login,user.id);
          if (localStorage.getItem(slot)) throw new Error("That username is already taken.");
          localStorage.setItem(slot,JSON.stringify(user));
        } else await unseal(key,user.proof,user.id);
        sessionStorage.setItem(sessionKey,JSON.stringify({login, secret:encode(await crypto.subtle.exportKey("raw",key))}));
        location.reload();
      } catch (err) { message.textContent = err.name === "Error" ? err.message : "Could not sign in. Check your password and browser storage."; }
      finally { btn.disabled = false; }
    };
  }
  byId("sign-out").onclick = async () => { await activity.pending; sessionStorage.removeItem(sessionKey); location.reload(); };
}
const colours = {Lavender:"#aa83e6", Peach:"#ee966e", Mint:"#55ae91", Sky:"#609fd8", Rose:"#da739c", Amber:"#e2a82d", Coral:"#f27865", Cherry:"#db4967", Plum:"#a25dae", Indigo:"#7668cc", Cobalt:"#4277df", Teal:"#209b98", Forest:"#4c945b", Lime:"#a1b948", Copper:"#be7f50", Slate:"#8195ad"};
function styleOf(key) { return JSON.parse(activity.getItem("style/" + key) || "{}"); }
function pickerValue(type) {
  return {colour:byId(type+"-style").querySelector("input:checked")?.value || ""};
}
function decorate(el,name,style) {
  el.textContent = name;
  if (Object.hasOwn(colours,style.colour)) { el.classList.add("coded"); el.style.setProperty("--code",colours[style.colour]); }
}
function setupPickers() {
  for (const type of ["task","habit"]) {
    const group=document.createElement("fieldset"), legend=document.createElement("legend");
    legend.textContent=type === "task" ? "Task colour" : "Habit colour";
    group.className="swatches"; group.append(legend);
    const selected=type === "task" ? styleOf("my_task").colour : "";
    for (const [name,colour] of [["","transparent"],...Object.entries(colours)]) {
      const label=document.createElement("label"), radio=document.createElement("input"), dot=document.createElement("i");
      radio.type="radio"; radio.name=type+"-colour"; radio.value=name;
      radio.checked=name===(Object.hasOwn(colours,selected) ? selected : "");
      dot.style.background=colour; dot.setAttribute("aria-hidden","true");
      label.append(radio,dot,name || "None"); group.append(label);
    }
    byId(type+"-style").append(group);
  }
  const preview=()=>{
    const name=pickerValue("task").colour;
    byId("task-input").style.borderInlineStart=name ? "5px solid "+colours[name] : "";
  };
  byId("task-style").onchange=()=>{activity.setItem("style/my_task",JSON.stringify(pickerValue("task")));preview();};
  preview();
}
function dayNumber(key) {
  const [y,m,d] = key.split("-").map(Number);
  return Date.UTC(y,m-1,d)/86400000;
}
function renderTrend(rows) {
  const panel=byId("trend-graph");
  const last=rows.length-1;
  const oldSlider=panel.querySelector("input");
  const selected=oldSlider && Number(oldSlider.max)===last ? Number(oldSlider.value) : last;
  const svgNode=(tag,attrs)=>{
    const node=document.createElementNS("http://www.w3.org/2000/svg",tag);
    for(const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
    return node;
  };
  const svg=svgNode("svg",{viewBox:"0 0 640 178",role:"img","aria-label":"Daily completed tasks, habit check-ins, and scheduled habits"});
  const x=i=>36+590*i/last;
  const peak=Math.max(2,...rows.flatMap(d=>[d.tasks,d.habits,d.scheduled]));
  const y=n=>150-132*n/peak;
  for(const n of new Set([0,Math.floor(peak/2),peak])){
    svg.append(svgNode("line",{x1:32,x2:626,y1:y(n),y2:y(n),class:"graph-grid"}));
    const tick=svgNode("text",{x:26,y:y(n)+4,"text-anchor":"end"}); tick.textContent=n; svg.append(tick);
  }
  for(const [field,stroke,dash] of [["tasks","#9472bb",""],["habits","#bd764a",""],["scheduled","currentColor","4 5"]]){
    const points=rows.map((d,i)=>x(i)+","+y(d[field])).join(" ");
    svg.append(svgNode("polyline",{points,fill:"none",stroke,"stroke-width":field==="scheduled"?1.5:3,"stroke-dasharray":dash}));
  }
  const dateLabel=d=>new Date(d.day*86400000).toLocaleDateString(undefined,{timeZone:"UTC",month:"short",day:"numeric"});
  for(const i of [0,last]){
    const tick=svgNode("text",{x:x(i),y:174,"text-anchor":i?"end":"start"});tick.textContent=dateLabel(rows[i]);svg.append(tick);
  }
  const cursor=svgNode("line",{y1:12,y2:150,class:"graph-cursor"});svg.append(cursor);
  const slider=document.createElement("input"), readout=document.createElement("output");
  slider.type="range";slider.min=0;slider.max=last;slider.value=selected;
  slider.setAttribute("aria-label","Inspect activity by date");
  const inspect=()=>{
    const i=Number(slider.value), d=rows[i];
    cursor.setAttribute("x1",x(i));cursor.setAttribute("x2",x(i));
    readout.textContent=dateLabel(d)+" · Tasks: "+d.tasks+" · Habits: "+d.habits+" of "+d.scheduled+" scheduled";
    slider.setAttribute("aria-valuetext",readout.textContent);
  };
  slider.oninput=inspect;
  svg.onclick=event=>{
    const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    slider.value=Math.round((point.x-36)*last/590); inspect();
  };
  const key=document.createElement("small");key.textContent="Dashed line: scheduled habits";
  panel.replaceChildren(key,svg,slider,readout);inspect();
}
function renderStats() {
  const keys = activity.keys();
  const habits = new Map();
  for (const k of keys.filter(k => k.startsWith("ignition.habit."))) {
    const style = styleOf(k);
    habits.set(k.slice("ignition.habit.".length),{name:activity.getItem(k),style,count:0,since:style.since ? dayNumber(style.since) : -Infinity});
  }
  const days = new Map();
  for (const k of keys.filter(k => k.startsWith("ignition.habitCheck."))) {
    const [id,date] = k.slice("ignition.habitCheck.".length).split("/");
    const h = habits.get(id);
    if (!h || activity.getItem(k) !== "1") continue;
    const day = dayNumber(date);
    h.count++; h.since = Math.min(h.since,day);
    days.set(day,(days.get(day)||0)+1);
  }
  const roster = [...habits.values()];
  const due = d => roster.filter(h => h.since <= d && scheduledOn(h.style,d)).length;
  let longest=0, streak=0, previous=-Infinity;
  for (const day of [...days.keys()].sort((a,b)=>a-b)) {
    if (due(day) !== days.get(day)) continue;
    // Rest days preserve a streak. A missed scheduled day breaks it.
    if (Number.isFinite(previous)) {
      for (let gap=previous+1; gap<day; gap++) {
        if (due(gap)) { streak=0; break; }
      }
    }
    streak++;
    longest = Math.max(longest,streak); previous=day;
  }
  const best = Math.max(0,...roster.map(h=>h.count));
  const now = new Date();
  const today = Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000;
  for (let gap=previous+1; Number.isFinite(gap) && gap<today; gap++) {
    if (due(gap)) { streak=0; break; }
  }
  const taskDays = new Map();
  const tasks = keys.filter(k=>k.startsWith("ignition.completed."));
  for (const key of tasks) {
    const day = dayNumber(key.slice("ignition.completed.".length).split("/")[0]);
    taskDays.set(day,(taskDays.get(day)||0)+1);
  }
  const activeDays = new Set([...days.keys(),...taskDays.keys()]);
  const view=byId("graph-view").value;
  const span=view==="line30" ? 30 : 7;
  const week = Array.from({length:span},(_,i)=>{
    const day = today-span+1+i;
    return {day, tasks:taskDays.get(day)||0, habits:days.get(day)||0, scheduled:due(day)};
  });
  const peak = Math.max(1,...week.map(d=>d.tasks+d.habits));
  const chart = byId("weekly-activity");
  chart.hidden=view!=="bars";
  byId("bar-guide").hidden=chart.hidden;
  byId("trend-graph").hidden=!chart.hidden;
  if (chart.hidden) renderTrend(week);
  chart.replaceChildren();
  for (const d of (chart.hidden ? [] : week)) {
    const col=document.createElement("div"), track=document.createElement("div");
    const total=document.createElement("strong"), label=document.createElement("small");
    const date=new Date(d.day*86400000);
    const summary = date.toLocaleDateString(undefined,{timeZone:"UTC",month:"short",day:"numeric"}) + " · " + d.tasks+" tasks, "+d.habits+" of "+d.scheduled+" scheduled habits completed";
    col.title=summary; col.setAttribute("role","img"); col.setAttribute("aria-label",summary);
    track.className="activity-track";
    for (const kind of ["tasks","habits"]) {
      const segment=document.createElement("i");
      segment.className="chart-"+kind; segment.style.height=(100*d[kind]/peak)+"%"; track.append(segment);
    }
    total.textContent=d.tasks+d.habits;
    label.textContent=d.day===today?"Today":date.toLocaleDateString(undefined,{timeZone:"UTC",weekday:"short"});
    const ratio=document.createElement("small");
    ratio.className="daily-ratio";
    ratio.textContent=d.habits+"/"+d.scheduled;
    col.append(total,track,label,ratio); chart.append(col);
  }
  const weeklyTasks=week.reduce((sum,d)=>sum+d.tasks,0);
  const weeklyHabits=week.reduce((sum,d)=>sum+d.habits,0);
  const weeklyDue=week.reduce((sum,d)=>sum+d.scheduled,0);
  byId("weekly-caption").textContent=weeklyTasks+" completed tasks · "+weeklyHabits+" habit check-ins"+(weeklyDue ? " · "+Math.round(weeklyHabits*100/weeklyDue)+"% of scheduled check-ins completed" : " · No habits scheduled");
  const favourites = roster.filter(h=>h.count===best && best).map(h=>h.name);
  byId("stats-owner").textContent = activity.getItem("ignition.username") || activity.user?.name || "Guest";
  const grid = byId("metrics"); grid.replaceChildren();
  for (const [label,value,detail] of [
    ["Current habit streak",streak+" "+(streak===1?"day":"days"),"Your ongoing run of completed scheduled days. Today stays open until midnight."],
    ["Active days",activeDays.size,"Distinct days with a completed task or a habit check-in."],
    ["Longest habit streak",longest+" "+(longest===1?"day":"days"),"Scheduled days you completed every due habit. Rest days preserve your streak."],
    ["Favourite habit",favourites.join(", ") || "No check-ins yet",best ? best+" check-ins per favourite" : "Your most checked-off habit appears here."],
    ["Habit check-ins",roster.reduce((sum,h)=>sum+h.count,0),"Across your tracked habits"],
    ["Completed tasks",tasks.length,"Tasks marked done during focus sessions"]
  ]) {
    const card=document.createElement("article"), heading=document.createElement("h2"), number=document.createElement("strong"), note=document.createElement("p");
    heading.textContent=label; number.textContent=value; note.textContent=detail;
    card.append(heading,number,note); grid.append(card);
  }
}
