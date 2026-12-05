"use strict";
const byId = id => document.getElementById(id);
const el = (tag, props, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === "text") n.textContent = v;
    else if (k === "class") n.className = v;
    else if (k.startsWith("on") || (k in n && !k.includes("-"))) n[k] = v;
    else n.setAttribute(k, v);
  }
  n.append(...kids); return n;
};
const habitPfx = "ignition.habit.", archPfx = "ignition.archivedHabit.", itemPfx = "ignition.planItem/";
const donePfx = "ignition.completed.", checkPfx = "ignition.habitCheck.", timerKey = "ignition.activeTimer";
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const activity = (() => {
  const mem = new Map(); let store = null;
  try { localStorage.setItem("_ig", "1"); localStorage.removeItem("_ig"); store = localStorage; } catch {}
  return {
    keys: () => store ? Object.keys(store) : [...mem.keys()],
    getItem: k => store ? store.getItem(k) : (mem.get(k) ?? null),
    setItem: (k, v) => store ? store.setItem(k, String(v)) : mem.set(k, String(v)),
    removeItem: k => store ? store.removeItem(k) : mem.delete(k)
  };
})();
const dateKey = d => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const dayNum = k => { const [y, m, d] = k.split("-").map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
const todayNum = () => dayNum(dateKey(new Date()));
const isoDay = d => new Date(d * 86400000).toISOString().slice(0, 10);
const activeHabits = () => activity.keys().filter(k => k.startsWith(habitPfx) && !activity.getItem(archPfx + k.slice(15)));
function streakOf(checks, today) {
  let cur = 0, best = 0, prev;
  for (const d of [...checks].filter(d => d <= today).sort((a, b) => a - b)) {
    if (prev !== undefined && d - prev > 1) cur = 0;
    best = Math.max(best, ++cur); prev = d;
  }
  return { cur: prev !== undefined && today - prev > 1 ? 0 : cur, best };
}
function readTasks() {
  const items = [], completed = new Set();
  for (const k of activity.keys()) {
    if (k.startsWith(donePfx)) completed.add(k.split("/")[1]);
    if (k.startsWith(itemPfx)) { const i = JSON.parse(activity.getItem(k) || "null"); if (i?.kind === "task") items.push(i); }
  }
  return { items, completed };
}
function celebrate(anchor) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const r = anchor?.getBoundingClientRect(), pal = ["#aa83e6", "#ee966e", "#55ae91", "#609fd8", "#da739c", "#e2a82d"];
  const burst = el("div", { class: "confetti", "aria-hidden": "true", style: `left:${r ? r.left + r.width / 2 + "px" : "50%"};top:${r ? r.top + "px" : "42%"}` });
  for (let i = 0; i < 18; i++) {
    const f = el("i", { style: `background:${pal[i % pal.length]};--x:${(Math.random() - .5) * 240}px;--y:${-30 - Math.random() * 100}px;--turn:${Math.random() * 360}deg` });
    burst.append(f);
  }
  document.body.append(burst); setTimeout(() => burst.remove(), 950);
}
(() => {
  const dayText = byId("day-text"), barFill = byId("bar-fill"), taskInput = byId("task-input"), statusText = byId("status-text");
  const countdownEl = byId("countdown"), startBtn = byId("start"), choiceBtns = byId("choice-buttons"), pomoBtns = byId("pomo-buttons");
  const demoBtn = byId("demo-btn"), logList = byId("log-list"), home = byId("home"), username = byId("username");
  const dashTask = byId("dashboard-task"), themeBtn = byId("theme-toggle"), focusScreen = byId("focus-screen");
  const timerPanel = document.querySelector(".motivation"), timerSlot = timerPanel.parentElement, screenToggle = byId("screen-toggle");
  const habitName = byId("habit-name"), queueDate = byId("queue-date");
  let session = null, shownPhase = "", demoMode = false, selDate = new Date(), weekOffset = 0, shownToday, selMins = 2, dashTaskId, ownsFS = false;
  queueDate.value = isoDay(todayNum());
  const readProfiles = () => {
    const days = new Map(), get = d => (days.has(d) ? days : days.set(d, { tasks: [], habits: [] })).get(d);
    for (const k of activity.keys()) {
      if (k.startsWith(donePfx)) get(k.slice(19).split("/")[0]).tasks.push(activity.getItem(k));
      else if (k.startsWith(checkPfx) && activity.getItem(k) === "1") {
        const [id, d] = k.slice(20).split("/"), name = activity.getItem(habitPfx + id);
        if (name && d) get(d).habits.push(name);
      }
    }
    return days;
  };
  const renderTheme = () => {
    const dark = (activity.getItem("ignition.theme") || "dark") === "dark";
    document.documentElement.dataset.theme = dark ? "dark" : "light"; themeBtn.textContent = dark ? "☼" : "☾";
  };
  themeBtn.onclick = () => { activity.setItem("ignition.theme", document.documentElement.dataset.theme === "dark" ? "light" : "dark"); renderTheme(); };
  renderTheme();
  const updateDayBar = () => {
    const now = new Date(), left = Math.max(0, Math.min(960, 1380 - (now.getHours() * 60 + now.getMinutes()))), pct = Math.round(left / 9.6);
    dayText.textContent = `${pct}% of your day left (${Math.floor(left / 60)}h ${left % 60}m until 11:00 PM)`;
    barFill.style.width = pct + "%"; barFill.style.background = pct > 50 ? "#10b981" : pct > 20 ? "#f59e0b" : "#ef4444";
  };
  updateDayBar(); setInterval(updateDayBar, 1000);
  const leaveFS = () => { if (ownsFS && document.fullscreenElement) document.exitFullscreen().catch(() => {}); ownsFS = false; };
  const openFS = () => {
    if (focusScreen.open) return;
    focusScreen.append(timerPanel, byId("scratchpad")); screenToggle.hidden = false; screenToggle.textContent = "Exit full screen";
    focusScreen.showModal(); screenToggle.focus();
    if (!document.fullscreenElement && document.fullscreenEnabled) document.documentElement.requestFullscreen().then(() => { ownsFS = true; if (!focusScreen.open) leaveFS(); }).catch(() => {});
  };
  const closeFS = () => {
    if (!focusScreen.open) return;
    focusScreen.close(); document.body.append(byId("scratchpad")); timerSlot.append(timerPanel);
    leaveFS(); screenToggle.textContent = "Full screen"; screenToggle.focus();
  };
  screenToggle.onclick = () => focusScreen.open ? closeFS() : openFS();
  focusScreen.oncancel = e => { e.preventDefault(); closeFS(); };
  document.addEventListener("fullscreenchange", () => { if (ownsFS && !document.fullscreenElement) closeFS(); });
  const saveTimer = next => { activity.setItem(timerKey, JSON.stringify(next)); syncTimer(); };
  function startIgnition(plannedTask, mins) {
    if (!taskInput.value.trim()) { taskInput.setCustomValidity("Enter a task to start."); taskInput.reportValidity(); return; }
    if (activity.getItem(timerKey)) { syncTimer(); return; }
    saveTimer({ id: crypto.randomUUID(), task: taskInput.value.trim(), plannedTask, mode: mins > 2 ? "pomodoro" : "ignition",
      demo: mins ? false : demoMode, endsAt: Date.now() + (mins ? mins * 60 : demoMode ? 5 : 120) * 1000 });
    openFS();
  }
  function startPomodoro() {
    if (!session) return;
    saveTimer({ ...session, mode: "pomodoro", demo: demoMode, endsAt: Date.now() + (demoMode ? 5 : 1500) * 1000 }); openFS();
  }
  function syncTimer() {
    const prev = session; session = JSON.parse(activity.getItem(timerKey) || "null");
    if (session) { demoMode = session.demo; taskInput.value = session.task; }
    else if (prev) { closeFS(); taskInput.value = activity.getItem("my_task") || ""; }
    shownPhase = ""; drawTimer(); if (prev?.id !== session?.id) renderQueue();
  }
  function drawTimer() {
    let phase = "idle", left = demoMode ? 5 : 120;
    if (session) {
      const rem = Math.ceil((session.endsAt - Date.now()) / 1000);
      if (rem > 0) { phase = session.mode; left = rem; }
      else if (session.mode === "ignition") { phase = "choice"; left = 0; }
      else { left = Math.max(0, rem + (session.demo ? 5 : 300)); phase = left ? "break" : "finished"; }
      const txt = `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`;
      countdownEl.textContent = txt; document.title = `${txt} — Focus`;
    }
    if (phase === shownPhase) return;
    shownPhase = phase;
    byId("home-timer-action").textContent = session ? "Return to session" : "Start focus";
    dashTask.disabled = taskInput.disabled = demoBtn.disabled = Boolean(session);
    if (session) dashTask.value = session.task;
    for (const p of byId("duration-pills").children) p.disabled = Boolean(session);
    screenToggle.hidden = !session; if (session && !focusScreen.open) screenToggle.textContent = "Full screen";
    startBtn.style.display = session ? "none" : "inline-flex";
    startBtn.textContent = demoMode ? "Start 5 seconds →" : "Start 2 minutes →";
    demoBtn.setAttribute("aria-pressed", String(demoMode));
    choiceBtns.querySelector("button").textContent = demoMode ? "Start 5-second Pomodoro" : "Start 25m Pomodoro";
    choiceBtns.style.display = ["choice", "finished"].includes(phase) ? "flex" : "none";
    pomoBtns.style.display = ["pomodoro", "break"].includes(phase) ? "flex" : "none";
    statusText.textContent = { idle: "What's one thing you want to start?", ignition: demoMode ? "Five seconds on one task." : "Two minutes on one task.",
      choice: "Ready for a Pomodoro?", pomodoro: "Focus time", break: "Time for a break.", finished: "Break over. Ready for another?" }[phase];
    if (!session) { countdownEl.textContent = demoMode ? "00:05" : "02:00"; document.title = "Ignition + Pomodoro"; }
  }
  function stopTask(result) {
    if (!session) return;
    closeFS(); document.title = "Ignition + Pomodoro";
    logList.prepend(el("li", { text: `${taskInput.value} — ${result}` }));
    if (result === "Completed!") {
      celebrate(); selDate = new Date();
      activity.setItem(`${donePfx}${dateKey(selDate)}/${session.plannedTask || session.id}`, session.task);
      taskInput.value = ""; if (!session.plannedTask) activity.removeItem("my_task");
    }
    activity.removeItem(timerKey); syncTimer(); taskInput.focus();
  }
  const toggleDemo = () => { demoMode = !demoMode; shownPhase = ""; drawTimer(); };
  function renderQueue() {
    const host = byId("daily-queue"), day = dayNum(queueDate.value), data = readTasks();
    const taskForm = (ph, label, init, fn) => {
      const inp = el("input", { type: "text", required: true, maxLength: 180, value: init, placeholder: ph });
      return el("form", { class: "planner-form", onsubmit: e => { e.preventDefault(); const v = inp.value.trim(); if (v) fn(v); } }, inp, el("button", { text: label }));
    };
    const list = el("ul", { class: "planner-list" }, ...data.items.filter(i => i.day === day).map(item => {
      const done = data.completed.has(item.id), acts = el("div", { class: "planner-actions" });
      const row = el("li", { class: done ? "item-done" : "" }, el("span", { text: (done ? "✓ " : "") + item.name }));
      if (!done && day <= todayNum()) acts.append(el("button", { type: "button", text: session?.plannedTask === item.id ? "In progress" : "Work on it", disabled: Boolean(session), onclick: () => { taskInput.value = item.name; location.hash = "#focus"; startIgnition(item.id); } }));
      if (!done && session?.plannedTask !== item.id) acts.append(
        el("button", { type: "button", text: "Edit", onclick: () => { const f = taskForm("Edit task", "Save", item.name, name => { activity.setItem(itemPfx + item.id, JSON.stringify({ ...item, name })); renderQueue(); }); f.append(el("button", { type: "button", text: "Cancel", onclick: renderQueue })); row.replaceChildren(f); f.querySelector("input").focus(); } }),
        el("button", { type: "button", text: "Remove", onclick: () => { activity.removeItem(itemPfx + item.id); renderQueue(); } })
      );
      row.append(acts); return row;
    }));
    host.replaceChildren(list, taskForm("New task", "Add task", "", name => { const id = crypto.randomUUID(); activity.setItem(itemPfx + id, JSON.stringify({ id, kind: "task", day, name })); renderQueue(); }));
  }
  queueDate.onchange = () => { if (!queueDate.value) queueDate.value = isoDay(todayNum()); renderQueue(); };
  function renderHabits() {
    const today = new Date(); shownToday = dateKey(today);
    const mon = today.getDate() - ((today.getDay() + 6) % 7) + weekOffset * 7;
    const dates = Array.from({ length: 7 }, (_, i) => new Date(today.getFullYear(), today.getMonth(), mon + i));
    byId("habit-week").textContent = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).formatRange(dates[0], dates[6]);
    byId("next-week").disabled = weekOffset === 0;
    const keys = activeHabits().sort((a, b) => activity.getItem(a).localeCompare(activity.getItem(b)));
    byId("no-habits").hidden = keys.length > 0;
    const doneToday = keys.filter(k => activity.getItem(`${checkPfx}${k.slice(15)}/${shownToday}`) === "1").length;
    byId("habit-overview").textContent = keys.length ? `${doneToday} of ${keys.length} today` : "None yet";
    byId("habit-list").replaceChildren(...keys.map(key => {
      const name = activity.getItem(key), id = key.slice(15);
      const arch = el("button", { text: "Archive", onclick: () => { if (arch.dataset.ok !== "1") { arch.dataset.ok = "1"; arch.textContent = "Confirm"; setTimeout(() => { arch.dataset.ok = ""; arch.textContent = "Archive"; }, 3000); return; } activity.setItem(archPfx + id, dateKey(new Date())); renderHabits(); } });
      const days = el("div", { class: "habit-days" }, ...dates.map(dt => {
        const ck = `${checkPfx}${id}/${dateKey(dt)}`;
        const box = el("input", { type: "checkbox", checked: activity.getItem(ck) === "1", disabled: dt > today, onchange: () => { if (box.checked) { activity.setItem(ck, "1"); celebrate(box); } else activity.removeItem(ck); renderHabits(); } });
        return el("label", null, dt.toLocaleDateString(undefined, { weekday: "short" }), box);
      }));
      return el("section", { class: "habit-row" }, el("div", { class: "habit-heading" }, el("strong", { text: name }), arch), days);
    }));
  }
  byId("habit-form").onsubmit = e => { e.preventDefault(); const n = habitName.value.trim(); if (n) { activity.setItem(habitPfx + crypto.randomUUID(), n); habitName.value = ""; weekOffset = 0; renderHabits(); } };
  byId("prev-week").onclick = () => { weekOffset--; renderHabits(); };
  byId("next-week").onclick = () => { weekOffset++; renderHabits(); };
  function changeMonth(off) { selDate = new Date(selDate.getFullYear(), selDate.getMonth() + off, 1); renderHistory(); }
  function renderHistory() {
    const y = selDate.getFullYear(), m = selDate.getMonth(), today = new Date(), profiles = readProfiles(), days = byId("days");
    byId("month-label").textContent = selDate.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    byId("next-month").disabled = y === today.getFullYear() && m === today.getMonth();
    days.replaceChildren(...weekdays.map(w => el("span", { class: "weekday", text: w })));
    for (let n = 1, last = new Date(y, m + 1, 0).getDate(); n <= last; n++) {
      const dt = new Date(y, m, n), p = profiles.get(dateKey(dt)), has = (p?.tasks.length || 0) + (p?.habits.length || 0);
      const btn = el("button", { class: "day" + (has ? " has-activity" : ""), text: String(n), "aria-pressed": n === selDate.getDate(), onclick: () => { selDate = dt; renderHistory(); } });
      if (n === 1) btn.style.gridColumnStart = ((dt.getDay() + 6) % 7) + 1;
      if (dt.toDateString() === today.toDateString()) btn.setAttribute("aria-current", "date");
      days.append(btn);
    }
    byId("selected-weekday").textContent = selDate.toLocaleDateString(undefined, { weekday: "long" });
    byId("selected-date").textContent = selDate.toLocaleDateString(undefined, { month: "long", day: "numeric" });
    const p = profiles.get(dateKey(selDate)), tasks = p?.tasks || [], habits = p?.habits || [];
    byId("empty-day").hidden = Boolean(tasks.length || habits.length);
    for (const [id, arr] of [["day-tasks", tasks], ["day-habits", habits]]) { const ul = byId(id); ul.parentElement.hidden = !arr.length; ul.replaceChildren(...arr.map(t => el("li", { text: t }))); }
  }
  byId("history-today").onclick = () => { selDate = new Date(); renderHistory(); };
  function renderStats() {
    const keys = activity.keys(), habits = new Map(), hDays = new Map(), tDays = new Map(), dTasks = new Map(), today = todayNum();
    const addT = (d, id) => (dTasks.has(d) ? dTasks : dTasks.set(d, new Set())).get(d).add(id);
    for (const k of keys.filter(k => k.startsWith(habitPfx))) habits.set(k.slice(15), { name: activity.getItem(k), checks: new Set(), arch: Boolean(activity.getItem(archPfx + k.slice(15))) });
    for (const k of keys.filter(k => k.startsWith(checkPfx) && activity.getItem(k) === "1")) { const [id, dStr] = k.slice(20).split("/"), h = habits.get(id); if (h) { const d = dayNum(dStr); h.checks.add(d); hDays.set(d, (hDays.get(d) || 0) + 1); } }
    for (const i of readTasks().items) addT(i.day, i.id);
    const doneTasks = keys.filter(k => k.startsWith(donePfx));
    for (const k of doneTasks) { const d = dayNum(k.slice(19).split("/")[0]); addT(d, k.split("/")[1]); tDays.set(d, (tDays.get(d) || 0) + 1); }
    const roster = [...habits.values()], activeCount = activeHabits().length;
    const week = Array.from({ length: 7 }, (_, i) => { const d = today - 6 + i; return { d, tasks: tDays.get(d) || 0, totalTasks: dTasks.get(d)?.size || 0, habits: hDays.get(d) || 0, scheduled: Math.max(activeCount, hDays.get(d) || 0) }; });
    const peak = Math.max(1, ...week.map(w => Math.max(w.totalTasks, w.scheduled)));
    byId("weekly-activity").replaceChildren(...week.map(w => el("div", null,
      el("div", { class: "activity-track" }, ...["totalTasks", "tasks", "scheduled", "habits"].map(k => el("i", { class: "chart-" + k, style: `height:${100 * w[k] / peak}%` }))),
      el("small", { text: w.d === today ? "Today" : new Date(w.d * 86400000).toLocaleDateString(undefined, { timeZone: "UTC", weekday: "short" }) }),
      el("small", { class: "daily-ratio", text: `${w.tasks}/${w.totalTasks}` }), el("small", { class: "daily-ratio", text: `${w.habits}/${w.scheduled}` })
    )));
    const sum = f => week.reduce((s, w) => s + w[f], 0);
    byId("weekly-caption").textContent = `${sum("tasks")} of ${sum("totalTasks")} tasks · ${sum("habits")} of ${sum("scheduled")} habits completed`;
    byId("stats-owner").textContent = activity.getItem("ignition.username") || "FocusFox";
    const full = streakOf([...hDays.keys()].filter(d => activeCount && hDays.get(d) >= activeCount), today);
    byId("metrics").replaceChildren(...[["Current streak", `${full.cur} days`], ["Longest streak", `${full.best} days`], ["Habit check-ins", roster.reduce((s, h) => s + h.checks.size, 0)], ["Completed tasks", doneTasks.length]]
      .map(([h, v]) => el("article", null, el("h2", { text: h }), el("strong", { text: String(v) }))));
    byId("streak-rows").replaceChildren(...roster.map(h => { const s = streakOf(h.checks, today); return el("tr", null, el("td", { text: h.name }), el("td", { text: `${h.arch ? 0 : s.cur}d` }), el("td", { text: `${s.best}d` })); }));
    byId("streak-table").hidden = !roster.length; byId("streak-empty").hidden = Boolean(roster.length);
  }
  function renderHome() {
    const name = activity.getItem("ignition.username") || "FocusFox", today = new Date(), day = todayNum(), p = readProfiles().get(dateKey(today)), tc = p?.tasks.length || 0, hc = p?.habits.length || 0;
    byId("display-name").textContent = name; if (document.activeElement !== username) username.value = name;
    byId("home-date").textContent = today.toLocaleDateString(undefined, { dateStyle: "full" });
    byId("task-total").textContent = tc; byId("habit-total").textContent = hc;
    const data = readTasks(), pending = data.items.filter(i => i.day === day && !data.completed.has(i.id));
    byId("up-empty").hidden = Boolean(pending.length);
    byId("up-next").replaceChildren(...pending.slice(0, 3).map(i => el("li", null,
      el("input", { type: "checkbox", disabled: session?.plannedTask === i.id, onchange: () => { activity.setItem(`${donePfx}${dateKey(new Date())}/${i.id}`, i.name); renderHome(); } }),
      el("button", { text: i.name, disabled: Boolean(session), onclick: () => { dashTask.value = i.name; dashTaskId = i.id; dashTask.focus(); } })
    )));
    byId("task-progress").max = Math.max(1, tc + pending.length); byId("task-progress").value = tc;
    byId("habit-progress").max = Math.max(1, hc, activeHabits().length); byId("habit-progress").value = hc;
  }
  const pickDur = b => { selMins = Number(b.dataset.minutes); for (const p of byId("duration-pills").children) p.setAttribute("aria-pressed", p === b); };
  for (const p of byId("duration-pills").children) p.onclick = () => pickDur(p);
  dashTask.oninput = () => { dashTaskId = undefined; };
  byId("dashboard-focus").onsubmit = e => { e.preventDefault(); if (session) { location.hash = "#focus"; openFS(); return; } if (!dashTask.value.trim()) return; taskInput.value = dashTask.value.trim(); location.hash = "#focus"; startIgnition(dashTaskId, selMins); dashTaskId = undefined; };
  byId("account-form").onsubmit = e => { e.preventDefault(); const v = username.value.trim(); if (v) { activity.setItem("ignition.username", v); renderHome(); } };
  taskInput.value = activity.getItem("my_task") || "";
  taskInput.oninput = () => { activity.setItem("my_task", taskInput.value); taskInput.setCustomValidity(""); };
  taskInput.onkeydown = e => { if (e.key === "Enter" && !e.isComposing) startIgnition(); };
  const note = byId("thought"), pad = byId("scratchpad");
  const loadNote = () => { const r = JSON.parse(activity.getItem("quick-note") || "null"); note.value = r && r.until > Date.now() ? r.text : ""; };
  note.oninput = () => note.value ? activity.setItem("quick-note", JSON.stringify({ text: note.value, until: Date.now() + 86400000 })) : activity.removeItem("quick-note");
  byId("clear-thought").onclick = () => { note.value = ""; note.oninput(); note.focus(); };
  pad.ontoggle = () => { if (pad.open) { loadNote(); note.focus(); } };
  loadNote();
  document.addEventListener("keydown", e => {
    if (e.defaultPrevented || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.target.closest("input,textarea,select")) return;
    if (e.key.toLowerCase() === "n") { e.preventDefault(); pad.open = !pad.open; }
    else if (!home.hidden && !session && /^[123]$/.test(e.key)) pickDur(byId("duration-pills").children[Number(e.key) - 1]);
  });
  function navigate() {
    if (location.hash !== "#focus") closeFS();
    const h = location.hash, views = { home: !["#focus", "#profile", "#stats", "#account"].includes(h), workspace: h === "#focus", history: h === "#profile", stats: h === "#stats", account: h === "#account" };
    for (const [id, on] of Object.entries(views)) byId(id).hidden = !on;
    for (const [id, on] of [["home-link", views.home], ["focus-link", views.workspace], ["history-link", views.history], ["stats-link", views.stats], ["account-link", views.account]]) byId(id).setAttribute("aria-current", on ? "page" : "false");
    if (views.home || views.account) renderHome();
    if (views.workspace) renderQueue();
    if (views.history) { selDate = new Date(); renderHistory(); }
    if (views.stats) renderStats();
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", navigate);
  Object.assign(window, { startIgnition, startPomodoro, stopTask, changeMonth, toggleDemo });
  renderHabits(); syncTimer(); navigate();
  setInterval(() => { if (session) drawTimer(); if (dateKey(new Date()) !== shownToday) { renderHabits(); renderQueue(); if (!home.hidden) renderHome(); } }, 250);
})();
