let tasks = [];
let completedTasks = [];
let habits = [];
let logs = [];
let selectedMinutes = 2;
let selectedTaskId = "";
let demoMode = false;
let timerInterval = null;
let currentMode = "idle";
let secondsLeft = 120;
let activeTaskName = "";
let activeTaskId = "";
let weekOffset = 0;
let historyDate = new Date();
let weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {}
}

function load(key, fallback) {
  try {
    let raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    return fallback;
  }
}

function toDateStr(date) {
  let y = date.getFullYear();
  let m = date.getMonth() + 1;
  let d = date.getDate();
  let mStr = m < 10 ? "0" + m : "" + m;
  let dStr = d < 10 ? "0" + d : "" + d;
  return y + "-" + mStr + "-" + dStr;
}

function todayStr() {
  return toDateStr(new Date());
}

function formatTime(totalSeconds) {
  let mins = Math.floor(totalSeconds / 60);
  let secs = totalSeconds % 60;
  let mStr = mins < 10 ? "0" + mins : "" + mins;
  let sStr = secs < 10 ? "0" + secs : "" + secs;
  return mStr + ":" + sStr;
}

function toggleTheme() {
  document.body.classList.toggle("dark");
  let isDark = document.body.classList.contains("dark");
  document.getElementById("theme-toggle").textContent = isDark ? "☼" : "☾";
  save("ig_dark", isDark);
}

function updateDayBar() {
  let now = new Date();
  let minsNow = now.getHours() * 60 + now.getMinutes();
  let minsLeft = 23 * 60 - minsNow;
  if (minsLeft < 0) minsLeft = 0;
  if (minsLeft > 960) minsLeft = 960;

  let percent = Math.round((minsLeft / 960) * 100);
  let hours = Math.floor(minsLeft / 60);
  let mins = minsLeft % 60;

  document.getElementById("day-text").textContent =
    percent + "% of your day left (" + hours + "h " + mins + "m until 11:00 PM)";

  let bar = document.getElementById("bar-fill");
  bar.style.width = percent + "%";
  if (percent > 50) bar.style.backgroundColor = "#10b981";
  else if (percent > 20) bar.style.backgroundColor = "#f59e0b";
  else bar.style.backgroundColor = "#ef4444";
}

function pickDuration(mins) {
  selectedMinutes = mins;
  document.getElementById("pill-2").className = mins === 2 ? "pill active" : "pill";
  document.getElementById("pill-15").className = mins === 15 ? "pill active" : "pill";
  document.getElementById("pill-25").className = mins === 25 ? "pill active" : "pill";
}

function startFromOverview(event) {
  event.preventDefault();
  if (currentMode !== "idle") {
    location.hash = "#focus";
    return;
  }
  let input = document.getElementById("dashboard-task");
  let name = input.value.trim();
  if (name === "") return;

  document.getElementById("task-input").value = name;
  location.hash = "#focus";
  startIgnition(selectedTaskId, selectedMinutes);
  selectedTaskId = "";
}

function toggleDemo() {
  if (currentMode !== "idle") return;
  demoMode = !demoMode;
  let btn = document.getElementById("demo-btn");
  btn.textContent = demoMode ? "5-second demo: ON" : "5-second demo: OFF";
  btn.className = demoMode ? "active-btn" : "";
  secondsLeft = demoMode ? 5 : 120;
  updateTimerUI();
}

function toggleFullscreen() {
  let box = document.getElementById("timer-box");
  box.classList.toggle("fullscreen");
  let isFS = box.classList.contains("fullscreen");
  document.getElementById("screen-toggle").textContent = isFS ? "Exit full screen" : "Full screen";
}

function updateTimerUI() {
  let timeText = formatTime(secondsLeft);
  document.getElementById("countdown").textContent = timeText;
  document.title = currentMode === "idle" ? "Ignition + Pomodoro" : timeText + " — Focus";

  let isRunning = currentMode !== "idle";
  document.getElementById("home-timer-action").textContent = isRunning ? "Return to session" : "Start focus";
  document.getElementById("task-input").disabled = isRunning;
  document.getElementById("dashboard-task").disabled = isRunning;
  document.getElementById("demo-btn").disabled = isRunning;
  document.getElementById("screen-toggle").style.display = isRunning ? "inline-block" : "none";

  document.getElementById("start").textContent = demoMode ? "Start 5 seconds →" : "Start 2 minutes →";
  document.getElementById("pomo-start-btn").textContent = demoMode ? "Start 5-second Pomodoro" : "Start 25m Pomodoro";

  document.getElementById("start-buttons").style.display = currentMode === "idle" ? "flex" : "none";
  document.getElementById("choice-buttons").style.display = (currentMode === "choice" || currentMode === "finished") ? "flex" : "none";
  document.getElementById("pomo-buttons").style.display = (currentMode === "ignition" || currentMode === "pomodoro" || currentMode === "break") ? "flex" : "none";
}

function startIgnition(taskId, mins) {
  let input = document.getElementById("task-input");
  let error = document.getElementById("task-error");
  let name = input.value.trim();

  if (name === "") {
    error.textContent = "Enter a task to start your session.";
    return;
  }

  error.textContent = "";
  activeTaskName = name;
  activeTaskId = taskId || "";

  if (mins && mins > 2) {
    currentMode = "pomodoro";
    secondsLeft = demoMode ? 5 : mins * 60;
    document.getElementById("status-text").textContent = "Focus time";
  } else {
    currentMode = "ignition";
    secondsLeft = demoMode ? 5 : 120;
    document.getElementById("status-text").textContent = demoMode ? "Five seconds on one task." : "Two minutes on one task.";
  }

  updateTimerUI();
  clearInterval(timerInterval);
  timerInterval = setInterval(tickTimer, 1000);
}

function startPomodoro() {
  currentMode = "pomodoro";
  secondsLeft = demoMode ? 5 : 25 * 60;
  document.getElementById("status-text").textContent = "Focus time";
  updateTimerUI();

  clearInterval(timerInterval);
  timerInterval = setInterval(tickTimer, 1000);
}

function tickTimer() {
  secondsLeft = secondsLeft - 1;
  if (secondsLeft < 0) secondsLeft = 0;

  if (secondsLeft === 0) {
    clearInterval(timerInterval);
    if (currentMode === "ignition") {
      currentMode = "choice";
      document.getElementById("status-text").textContent = "Ready for a Pomodoro?";
    } else if (currentMode === "pomodoro") {
      currentMode = "break";
      secondsLeft = demoMode ? 5 : 5 * 60;
      document.getElementById("status-text").textContent = "Time for a break.";
      timerInterval = setInterval(tickTimer, 1000);
    } else if (currentMode === "break") {
      currentMode = "finished";
      document.getElementById("status-text").textContent = "Break over. Ready for another?";
    }
  }

  updateTimerUI();
}

function stopTask(result) {
  clearInterval(timerInterval);
  document.getElementById("timer-box").classList.remove("fullscreen");
  document.getElementById("screen-toggle").textContent = "Full screen";

  if (activeTaskName !== "") {
    logs.unshift(activeTaskName + " — " + result);
    save("ig_logs", logs);
    renderLogs();
  }

  if (result === "Completed!") {
    completedTasks.push({ date: todayStr(), name: activeTaskName, taskId: activeTaskId });
    save("ig_completed", completedTasks);
    for (let i = 0; i < tasks.length; i++) {
      if (tasks[i].id === activeTaskId) tasks[i].done = true;
    }
    save("ig_tasks", tasks);
    document.getElementById("task-input").value = "";
  }

  currentMode = "idle";
  activeTaskName = "";
  activeTaskId = "";
  secondsLeft = demoMode ? 5 : 120;
  document.getElementById("status-text").textContent = "What's one thing you want to start?";
  updateTimerUI();
  renderQueue();
  renderHome();
}

function renderLogs() {
  let list = document.getElementById("log-list");
  list.innerHTML = "";
  document.getElementById("log-empty").style.display = logs.length === 0 ? "block" : "none";

  for (let i = 0; i < logs.length; i++) {
    let li = document.createElement("li");
    li.textContent = logs[i];
    list.appendChild(li);
  }
}

function addDailyTask(event) {
  event.preventDefault();
  let date = document.getElementById("queue-date").value;
  if (date < todayStr()) return;

  let input = document.getElementById("new-task-name");
  let name = input.value.trim();
  if (name === "") return;

  tasks.push({ id: "t" + Date.now(), date: date, name: name, done: false });
  input.value = "";
  save("ig_tasks", tasks);
  renderQueue();
  renderHome();
}

function renderQueue() {
  let date = document.getElementById("queue-date").value;
  let isPast = date < todayStr();
  document.getElementById("add-task-form").style.display = isPast ? "none" : "flex";
  document.getElementById("past-date-msg").style.display = isPast ? "block" : "none";

  let list = document.getElementById("daily-queue");
  list.innerHTML = "";

  for (let i = 0; i < tasks.length; i++) {
    if (tasks[i].date !== date) continue;

    let li = document.createElement("li");
    let span = document.createElement("span");
    span.textContent = (tasks[i].done ? "✓ " : "") + tasks[i].name;
    if (tasks[i].done) span.className = "done-text";

    let btns = document.createElement("div");
    btns.className = "btn-row";

    if (!tasks[i].done && date <= todayStr()) {
      let workBtn = document.createElement("button");
      workBtn.type = "button";
      workBtn.textContent = "Work on it";
      workBtn.disabled = currentMode !== "idle";
      workBtn.onclick = function () {
        document.getElementById("task-input").value = tasks[i].name;
        startIgnition(tasks[i].id, 2);
      };
      btns.appendChild(workBtn);
    }

    if (!tasks[i].done) {
      let delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.textContent = "Remove";
      delBtn.onclick = function () {
        tasks.splice(i, 1);
        save("ig_tasks", tasks);
        renderQueue();
        renderHome();
      };
      btns.appendChild(delBtn);
    }

    li.appendChild(span);
    li.appendChild(btns);
    list.appendChild(li);
  }
}

function addHabit(event) {
  event.preventDefault();
  let input = document.getElementById("habit-name");
  let name = input.value.trim();
  if (name === "") return;

  habits.push({ id: "h" + Date.now(), name: name, checks: [] });
  input.value = "";
  save("ig_habits", habits);
  renderHabits();
  renderHome();
}

function changeWeek(offset) {
  weekOffset = weekOffset + offset;
  if (weekOffset > 0) weekOffset = 0;
  renderHabits();
}

function renderHabits() {
  let today = new Date();
  let todayKey = todayStr();
  let dayOfWeek = (today.getDay() + 6) % 7;
  let monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - dayOfWeek + weekOffset * 7);

  let weekDates = [];
  for (let i = 0; i < 7; i++) {
    weekDates.push(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i));
  }

  document.getElementById("habit-week").textContent =
    weekDates[0].toLocaleDateString(undefined, { month: "short", day: "numeric" }) +
    " – " +
    weekDates[6].toLocaleDateString(undefined, { month: "short", day: "numeric" });
  document.getElementById("next-week").disabled = weekOffset === 0;
  document.getElementById("no-habits").style.display = habits.length === 0 ? "block" : "none";

  let doneToday = 0;
  for (let i = 0; i < habits.length; i++) {
    if (habits[i].checks.indexOf(todayKey) !== -1) doneToday = doneToday + 1;
  }
  document.getElementById("habit-overview").textContent =
    habits.length === 0 ? "None yet" : doneToday + " of " + habits.length + " today";

  let container = document.getElementById("habit-list");
  container.innerHTML = "";

  for (let i = 0; i < habits.length; i++) {
    let row = document.createElement("div");
    row.className = "habit-row";

    let head = document.createElement("div");
    head.className = "row-between";

    let title = document.createElement("strong");
    title.textContent = habits[i].name;

    let delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.textContent = "Remove";
    delBtn.onclick = function () {
      habits.splice(i, 1);
      save("ig_habits", habits);
      renderHabits();
      renderHome();
    };

    head.appendChild(title);
    head.appendChild(delBtn);

    let grid = document.createElement("div");
    grid.className = "habit-days";

    for (let d = 0; d < 7; d++) {
      let dt = weekDates[d];
      let dKey = toDateStr(dt);

      let label = document.createElement("label");
      label.textContent = weekdays[d];

      let box = document.createElement("input");
      box.type = "checkbox";
      box.checked = habits[i].checks.indexOf(dKey) !== -1;
      box.disabled = dKey > todayKey;
      box.onchange = function () {
        let idx = habits[i].checks.indexOf(dKey);
        if (box.checked && idx === -1) habits[i].checks.push(dKey);
        if (!box.checked && idx !== -1) habits[i].checks.splice(idx, 1);
        save("ig_habits", habits);
        renderHabits();
        renderHome();
      };

      label.appendChild(box);
      grid.appendChild(label);
    }

    row.appendChild(head);
    row.appendChild(grid);
    container.appendChild(row);
  }
}

function getDayActivity(dateKey) {
  let doneTaskNames = [];
  for (let i = 0; i < completedTasks.length; i++) {
    if (completedTasks[i].date === dateKey) doneTaskNames.push(completedTasks[i].name);
  }
  let doneHabitNames = [];
  for (let i = 0; i < habits.length; i++) {
    if (habits[i].checks.indexOf(dateKey) !== -1) doneHabitNames.push(habits[i].name);
  }
  return { tasks: doneTaskNames, habits: doneHabitNames };
}

function changeMonth(offset) {
  historyDate = new Date(historyDate.getFullYear(), historyDate.getMonth() + offset, 1);
  renderHistory();
}

function goHistoryToday() {
  historyDate = new Date();
  renderHistory();
}

function renderHistory() {
  let y = historyDate.getFullYear();
  let m = historyDate.getMonth();
  let today = new Date();

  document.getElementById("month-label").textContent =
    historyDate.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  document.getElementById("next-month").disabled = y === today.getFullYear() && m === today.getMonth();

  let grid = document.getElementById("days");
  grid.innerHTML = "";

  for (let i = 0; i < 7; i++) {
    let w = document.createElement("span");
    w.className = "weekday";
    w.textContent = weekdays[i];
    grid.appendChild(w);
  }

  let firstDay = new Date(y, m, 1);
  let startOffset = (firstDay.getDay() + 6) % 7;
  for (let i = 0; i < startOffset; i++) {
    grid.appendChild(document.createElement("span"));
  }

  let lastDate = new Date(y, m + 1, 0).getDate();
  for (let n = 1; n <= lastDate; n++) {
    let dt = new Date(y, m, n);
    let key = toDateStr(dt);
    let act = getDayActivity(key);

    let btn = document.createElement("button");
    btn.type = "button";
    btn.className = "day-btn";
    if (n === historyDate.getDate()) btn.className = btn.className + " selected";
    if (act.tasks.length > 0 || act.habits.length > 0) btn.className = btn.className + " has-dot";
    btn.textContent = n;
    btn.onclick = function () {
      historyDate = dt;
      renderHistory();
    };
    grid.appendChild(btn);
  }

  document.getElementById("selected-weekday").textContent =
    historyDate.toLocaleDateString(undefined, { weekday: "long" });
  document.getElementById("selected-date").textContent =
    historyDate.toLocaleDateString(undefined, { month: "long", day: "numeric" });

  let selectedAct = getDayActivity(toDateStr(historyDate));
  let hasAny = selectedAct.tasks.length > 0 || selectedAct.habits.length > 0;
  document.getElementById("empty-day").style.display = hasAny ? "none" : "block";

  document.getElementById("completed-tasks").style.display = selectedAct.tasks.length > 0 ? "block" : "none";
  let taskUl = document.getElementById("day-tasks");
  taskUl.innerHTML = "";
  for (let i = 0; i < selectedAct.tasks.length; i++) {
    let li = document.createElement("li");
    li.textContent = selectedAct.tasks[i];
    taskUl.appendChild(li);
  }

  document.getElementById("completed-habits").style.display = selectedAct.habits.length > 0 ? "block" : "none";
  let habitUl = document.getElementById("day-habits");
  habitUl.innerHTML = "";
  for (let i = 0; i < selectedAct.habits.length; i++) {
    let li = document.createElement("li");
    li.textContent = selectedAct.habits[i];
    habitUl.appendChild(li);
  }
}

function calcStreak(checkList) {
  let current = 0;
  let best = 0;
  let d = new Date();

  for (let i = 0; i < 365; i++) {
    let key = toDateStr(d);
    if (checkList.indexOf(key) !== -1) {
      current = current + 1;
      if (current > best) best = current;
    } else if (i > 0) {
      break;
    }
    d.setDate(d.getDate() - 1);
  }
  return { current: current, best: best };
}

function renderStats() {
  document.getElementById("stats-owner").textContent = load("ig_name", "FocusFox");

  let chart = document.getElementById("weekly-activity");
  chart.innerHTML = "";

  let weekRows = [];
  let maxVal = 1;
  let totalDoneTasks = 0;
  let totalScheduledTasks = 0;
  let totalDoneHabits = 0;
  let totalScheduledHabits = 0;

  for (let i = 6; i >= 0; i--) {
    let d = new Date();
    d.setDate(d.getDate() - i);
    let key = toDateStr(d);
    let act = getDayActivity(key);

    let dayTasksTotal = 0;
    for (let t = 0; t < tasks.length; t++) {
      if (tasks[t].date === key) dayTasksTotal = dayTasksTotal + 1;
    }
    if (act.tasks.length > dayTasksTotal) dayTasksTotal = act.tasks.length;

    let dayHabitsTotal = habits.length;
    if (act.habits.length > dayHabitsTotal) dayHabitsTotal = act.habits.length;

    totalDoneTasks = totalDoneTasks + act.tasks.length;
    totalScheduledTasks = totalScheduledTasks + dayTasksTotal;
    totalDoneHabits = totalDoneHabits + act.habits.length;
    totalScheduledHabits = totalScheduledHabits + dayHabitsTotal;

    if (dayTasksTotal > maxVal) maxVal = dayTasksTotal;
    if (dayHabitsTotal > maxVal) maxVal = dayHabitsTotal;

    weekRows.push({
      label: i === 0 ? "Today" : d.toLocaleDateString(undefined, { weekday: "short" }),
      tasksDone: act.tasks.length,
      tasksTotal: dayTasksTotal,
      habitsDone: act.habits.length,
      habitsTotal: dayHabitsTotal
    });
  }

  for (let i = 0; i < weekRows.length; i++) {
    let r = weekRows[i];
    let col = document.createElement("div");

    let bars = document.createElement("div");
    bars.className = "bar-group";

    let heights = [
      { cls: "purple-light", val: r.tasksTotal },
      { cls: "purple", val: r.tasksDone },
      { cls: "peach-light", val: r.habitsTotal },
      { cls: "peach", val: r.habitsDone }
    ];
    for (let b = 0; b < heights.length; b++) {
      let bar = document.createElement("i");
      bar.className = heights[b].cls;
      bar.style.height = Math.round((heights[b].val / maxVal) * 100) + "%";
      bars.appendChild(bar);
    }

    let lbl = document.createElement("small");
    lbl.textContent = r.label;
    let tRatio = document.createElement("div");
    tRatio.textContent = r.tasksDone + "/" + r.tasksTotal;
    let hRatio = document.createElement("div");
    hRatio.textContent = r.habitsDone + "/" + r.habitsTotal;

    col.appendChild(bars);
    col.appendChild(lbl);
    col.appendChild(tRatio);
    col.appendChild(hRatio);
    chart.appendChild(col);
  }

  document.getElementById("weekly-caption").textContent =
    totalDoneTasks + " of " + totalScheduledTasks + " tasks · " +
    totalDoneHabits + " of " + totalScheduledHabits + " habits completed";

  let allCheckins = 0;
  let bestStreak = 0;
  let rowsBody = document.getElementById("streak-rows");
  rowsBody.innerHTML = "";

  for (let i = 0; i < habits.length; i++) {
    allCheckins = allCheckins + habits[i].checks.length;
    let st = calcStreak(habits[i].checks);
    if (st.best > bestStreak) bestStreak = st.best;

    let tr = document.createElement("tr");
    let td1 = document.createElement("td");
    td1.textContent = habits[i].name;
    let td2 = document.createElement("td");
    td2.textContent = st.current + "d";
    let td3 = document.createElement("td");
    td3.textContent = st.best + "d";
    tr.appendChild(td1);
    tr.appendChild(td2);
    tr.appendChild(td3);
    rowsBody.appendChild(tr);
  }

  document.getElementById("streak-table").style.display = habits.length > 0 ? "table" : "none";
  document.getElementById("streak-empty").style.display = habits.length > 0 ? "none" : "block";

  let metrics = document.getElementById("metrics");
  metrics.innerHTML = "";
  let cards = [
    ["Completed tasks", completedTasks.length],
    ["Habit check-ins", allCheckins],
    ["Best habit streak", bestStreak + " days"],
    ["Active habits", habits.length]
  ];
  for (let i = 0; i < cards.length; i++) {
    let div = document.createElement("div");
    div.className = "card";
    let h = document.createElement("h3");
    h.textContent = cards[i][0];
    let num = document.createElement("h2");
    num.className = "top-gap";
    num.textContent = cards[i][1];
    div.appendChild(h);
    div.appendChild(num);
    metrics.appendChild(div);
  }
}

function renderHome() {
  let name = load("ig_name", "FocusFox");
  document.getElementById("display-name").textContent = name;
  document.getElementById("username").value = name;
  document.getElementById("home-date").textContent =
    new Date().toLocaleDateString(undefined, { dateStyle: "full" });

  let key = todayStr();
  let act = getDayActivity(key);
  document.getElementById("task-total").textContent = act.tasks.length;
  document.getElementById("habit-total").textContent = act.habits.length;

  let pending = [];
  for (let i = 0; i < tasks.length; i++) {
    if (tasks[i].date === key && !tasks[i].done) pending.push(tasks[i]);
  }

  let ul = document.getElementById("up-next");
  ul.innerHTML = "";
  document.getElementById("up-empty").style.display = pending.length === 0 ? "block" : "none";

  for (let i = 0; i < pending.length && i < 3; i++) {
    let item = pending[i];
    let li = document.createElement("li");

    let box = document.createElement("input");
    box.type = "checkbox";
    box.onchange = function () {
      item.done = true;
      completedTasks.push({ date: key, name: item.name, taskId: item.id });
      save("ig_tasks", tasks);
      save("ig_completed", completedTasks);
      renderHome();
      renderQueue();
    };

    let btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = item.name;
    btn.onclick = function () {
      document.getElementById("dashboard-task").value = item.name;
      selectedTaskId = item.id;
    };

    li.appendChild(box);
    li.appendChild(btn);
    ul.appendChild(li);
  }

  let totalT = act.tasks.length + pending.length;
  let taskPct = totalT === 0 ? 0 : Math.round((act.tasks.length / totalT) * 100);
  document.getElementById("task-progress").style.width = taskPct + "%";

  let totalH = habits.length;
  let habitPct = totalH === 0 ? 0 : Math.min(100, Math.round((act.habits.length / totalH) * 100));
  document.getElementById("habit-progress").style.width = habitPct + "%";
}

function saveUsername(event) {
  event.preventDefault();
  let name = document.getElementById("username").value.trim();
  if (name === "") return;
  save("ig_name", name);
  renderHome();
}

function saveNote() {
  save("ig_note", document.getElementById("thought").value);
}

function clearNote() {
  document.getElementById("thought").value = "";
  saveNote();
}

function navigate() {
  let hash = location.hash || "#home";
  let pages = ["home", "workspace", "history", "stats", "account"];
  for (let i = 0; i < pages.length; i++) {
    document.getElementById(pages[i]).style.display = "none";
  }

  let links = ["home-link", "focus-link", "history-link", "stats-link", "account-link"];
  for (let i = 0; i < links.length; i++) {
    document.getElementById(links[i]).className = "";
  }

  if (hash === "#focus") {
    document.getElementById("workspace").style.display = "block";
    document.getElementById("focus-link").className = "active-link";
    renderQueue();
  } else if (hash === "#profile") {
    document.getElementById("history").style.display = "block";
    document.getElementById("history-link").className = "active-link";
    renderHistory();
  } else if (hash === "#stats") {
    document.getElementById("stats").style.display = "block";
    document.getElementById("stats-link").className = "active-link";
    renderStats();
  } else if (hash === "#account") {
    document.getElementById("account").style.display = "block";
    document.getElementById("account-link").className = "active-link";
    renderHome();
  } else {
    document.getElementById("home").style.display = "block";
    document.getElementById("home-link").className = "active-link";
    renderHome();
  }
}

document.addEventListener("keydown", function (e) {
  if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
  if (e.key.toLowerCase() === "n") {
    let pad = document.getElementById("scratchpad");
    pad.open = !pad.open;
  } else if (e.key === "1") {
    pickDuration(2);
  } else if (e.key === "2") {
    pickDuration(15);
  } else if (e.key === "3") {
    pickDuration(25);
  }
});

function startApp() {
  let isDark = load("ig_dark", true);
  if (!isDark) {
    document.body.classList.remove("dark");
    document.getElementById("theme-toggle").textContent = "☾";
  }

  tasks = load("ig_tasks", []);
  completedTasks = load("ig_completed", []);
  habits = load("ig_habits", []);
  logs = load("ig_logs", []);
  document.getElementById("thought").value = load("ig_note", "");
  document.getElementById("queue-date").value = todayStr();

  window.addEventListener("hashchange", navigate);
  updateDayBar();
  setInterval(updateDayBar, 60000);
  renderLogs();
  renderHabits();
  renderQueue();
  updateTimerUI();
  navigate();
}

startApp();
