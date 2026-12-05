"use strict";
const weekdayLabels = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
const allWeekdays = [0,1,2,3,4,5,6];
function weekdaysAt(style, day) {
  let weekdays = style.weekdays || allWeekdays;
  for (const change of style.schedules || []) {
    if (change.from > day) break;
    weekdays = change.weekdays;
  }
  return weekdays;
}
function scheduledOn(style, day) {
  return weekdaysAt(style,day).includes((new Date(day * 86400000).getUTCDay()+6)%7);
}
function weekdayPicker(field, values) {
  for (const [index,name] of weekdayLabels.entries()) {
    const label = document.createElement("label");
    const box = document.createElement("input");
    box.type = "checkbox"; box.value = index; box.checked = values.includes(index);
    box.onchange = () => field.querySelector("input").setCustomValidity("");
    label.append(box,name); field.append(label);
  }
}
function selectedWeekdays(field) {
  return Array.from(field.querySelectorAll("input:checked"), box => Number(box.value));
}
function requireWeekday(field) {
  const box = field.querySelector("input");
  box.setCustomValidity("Choose at least one weekday."); box.reportValidity();
}
function scheduleEditor(key,style,name,refresh) {
  const today = new Date();
  const tomorrow = Date.UTC(today.getFullYear(),today.getMonth(),today.getDate()+1)/86400000;
  const current = weekdaysAt(style,tomorrow);
  const details = document.createElement("details"), summary = document.createElement("summary");
  const describe = days => days.length === 7 ? "Every day" : days.map(d=>weekdayLabels[d]).join(", ");
  const todayDays = weekdaysAt(style,tomorrow-1);
  summary.textContent = "Schedule · " + describe(todayDays) +
    (describe(todayDays) === describe(current) ? "" : " → " + describe(current) + " tomorrow");
  const field = document.createElement("fieldset"), legend = document.createElement("legend");
  legend.textContent = "Repeat from tomorrow"; field.append(legend);
  weekdayPicker(field,current);
  const save = document.createElement("button");
  save.type = "button"; save.textContent = "Save schedule";
  save.setAttribute("aria-label","Save schedule for "+name);
  save.onclick = () => {
    const weekdays = selectedWeekdays(field);
    if (!weekdays.length) { requireWeekday(field); return; }
    const schedules = (style.schedules || []).filter(change=>change.from < tomorrow);
    schedules.push({from:tomorrow, weekdays});
    activity.setItem("style/"+key,JSON.stringify({...style,schedules}));
    refresh();
    document.getElementById("habit-list").querySelectorAll("details summary")[detailsIndex]?.focus();
  };
  const detailsIndex = byId("habit-list").children.length;
  details.append(summary,field,save); return details;
}
function setupScratchpad() {
  const key = "quick-note", field = byId("thought"), panel = byId("scratchpad");
  let timeout;
  function restore() {
    clearTimeout(timeout);
    const record = JSON.parse(activity.getItem(key) || "null");
    const remaining = record ? record.until - Date.now() : 0;
    if (record && remaining <= 0) activity.removeItem(key);
    field.value = remaining > 0 ? record.text : "";
    if (remaining > 0) timeout = setTimeout(restore,remaining);
  }
  field.oninput = () => {
    clearTimeout(timeout);
    if (!field.value) { activity.removeItem(key); return; }
    const lifetime = 86400000;
    activity.setItem(key,JSON.stringify({text:field.value,until:Date.now()+lifetime}));
    timeout = setTimeout(restore,lifetime);
  };
  byId("clear-thought").onclick = () => { field.value=""; field.oninput(); field.focus(); };
  panel.ontoggle = () => { if (panel.open) { restore(); field.focus(); } };
  window.addEventListener("activity-refresh", () => { if (document.activeElement !== field) restore(); });
  restore();
}
function celebrate(anchor) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const rect = anchor?.getBoundingClientRect();
  const burst = document.createElement("div");
  burst.className = "confetti"; burst.setAttribute("aria-hidden","true");
  burst.style.left = rect ? rect.left+rect.width/2+"px" : "50%";
  burst.style.top = rect ? rect.top+"px" : "42%";
  const palette = Object.values(colours);
  for (let i=0; i<22; i++) {
    const flake = document.createElement("i");
    flake.style.background = palette[i%palette.length];
    flake.style.setProperty("--x",(Math.random()-.5)*250+"px");
    flake.style.setProperty("--y",(-30-Math.random()*100)+"px");
    flake.style.setProperty("--turn",Math.random()*360+"deg");
    burst.append(flake);
  }
  document.body.append(burst);
  setTimeout(()=>burst.remove(),950);
}
