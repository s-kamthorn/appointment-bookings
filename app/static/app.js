(function () {
  "use strict";

  const TOKEN_KEY = "appointment_access_token";
  const MINUTE_STEPS = [0, 15, 30, 45];
  const QUICK_DURATIONS = [
    { label: "15m", mins: 15 },
    { label: "30m", mins: 30 },
    { label: "45m", mins: 45 },
    { label: "1h", mins: 60 },
    { label: "1.5h", mins: 90 },
    { label: "2h", mins: 120 }
  ];

  const DEMO_ACCOUNTS = [
    { username: "admin", password: "Admin@123", is_admin: true, role: "Admin" },
    { username: "alice", password: "Alice@123", is_admin: false, role: "User" },
    { username: "bob", password: "Bob@123", is_admin: false, role: "User" }
  ];

  const SVG_PATHS = {
    clock: '<circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline>',
    check: '<circle cx="12" cy="12" r="10"></circle><path d="M9 12l2 2 4-4"></path>',
    alert: '<circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line>',
    history: '<circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 8 14"></polyline>',
    edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>',
    trash: '<polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line>',
    eyeOpen: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>',
    eyeClosed: '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line>'
  };

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function createIcon(name, size) {
    const px = size || 16;
    const span = document.createElement("span");
    span.className = "icon";
    span.innerHTML =
      '<svg width="' + px + '" height="' + px + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      SVG_PATHS[name] +
      "</svg>";
    return span;
  }

  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  function setToken(token) {
    localStorage.setItem(TOKEN_KEY, token);
  }

  function clearToken() {
    localStorage.removeItem(TOKEN_KEY);
  }

  function extractErrorMessage(data, fallback) {
    if (!data) return fallback;
    if (typeof data.detail === "string") return data.detail;
    if (Array.isArray(data.detail) && data.detail.length > 0) {
      return data.detail.map((item) => item.msg || String(item)).join("; ");
    }
    return fallback;
  }

  async function apiRequest(path, options) {
    const opts = options || {};
    const headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {});
    const token = getToken();
    if (token && !opts.skipAuth) {
      headers.Authorization = "Bearer " + token;
    }

    const response = await fetch(path, {
      method: opts.method || "GET",
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });

    if (response.status === 204) {
      return { ok: true, status: 204, data: null };
    }

    let data = null;
    try {
      data = await response.json();
    } catch (_) {
      data = null;
    }

    return { ok: response.ok, status: response.status, data: data };
  }

  // ==================== LOGIN PAGE ====================
  function initLoginPage() {
    const form = document.getElementById("login-form");
    const usernameInput = document.getElementById("username");
    const passwordInput = document.getElementById("password");
    const submitBtn = document.getElementById("login-submit-btn");
    const toggleBtn = document.getElementById("toggle-password-btn");
    const eyeIcon = document.getElementById("eye-icon");
    const alertBox = document.getElementById("login-alert");
    const alertIcon = document.getElementById("login-alert-icon");
    const alertTitle = document.getElementById("login-alert-title");
    const alertDetail = document.getElementById("login-alert-detail");
    const demoList = document.getElementById("demo-accounts-list");

    let selectedDemo = null;
    let showPassword = false;

    if (getToken()) {
      apiRequest("/api/auth/me").then((res) => {
        if (res.ok) {
          window.location.replace("/booking.html");
        } else {
          clearToken();
        }
      });
    }

    function showLoginError(title, detail) {
      alertBox.classList.remove("hidden");
      alertIcon.textContent = "";
      alertIcon.appendChild(createIcon("alert", 16));
      alertTitle.textContent = title;
      alertDetail.textContent = detail;
    }

    function hideLoginError() {
      alertBox.classList.add("hidden");
    }

    function renderDemoAccounts() {
      demoList.textContent = "";
      DEMO_ACCOUNTS.forEach((acc) => {
        const row = document.createElement("button");
        row.type = "button";
        row.className = selectedDemo === acc.username ? "demo-row selected" : "demo-row";

        const left = document.createElement("div");
        left.className = "demo-row-left";

        const avatar = document.createElement("span");
        avatar.className = acc.is_admin ? "avatar" : "avatar secondary";
        avatar.textContent = acc.username.charAt(0).toUpperCase();

        const info = document.createElement("div");
        const nameEl = document.createElement("p");
        nameEl.className = "demo-username";
        nameEl.textContent = acc.username;

        const passEl = document.createElement("p");
        passEl.className = "demo-password mono";
        passEl.textContent = acc.password;

        info.appendChild(nameEl);
        info.appendChild(passEl);
        left.appendChild(avatar);
        left.appendChild(info);

        const pill = document.createElement("span");
        pill.className = acc.is_admin ? "pill pill-admin" : "pill pill-user";
        pill.textContent = acc.role;

        row.appendChild(left);
        row.appendChild(pill);

        row.addEventListener("click", () => {
          selectedDemo = acc.username;
          usernameInput.value = acc.username;
          passwordInput.value = acc.password;
          hideLoginError();
          renderDemoAccounts();
          submitBtn.focus();
        });

        demoList.appendChild(row);
      });
    }

    toggleBtn.addEventListener("click", () => {
      showPassword = !showPassword;
      passwordInput.type = showPassword ? "text" : "password";
      toggleBtn.setAttribute("aria-label", showPassword ? "Hide password" : "Show password");
      toggleBtn.setAttribute("title", showPassword ? "Hide password" : "Show password");
      eyeIcon.innerHTML = showPassword ? SVG_PATHS.eyeClosed : SVG_PATHS.eyeOpen;
    });

    usernameInput.addEventListener("input", () => {
      selectedDemo = null;
      hideLoginError();
      renderDemoAccounts();
    });

    passwordInput.addEventListener("input", hideLoginError);

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      hideLoginError();

      const username = usernameInput.value.trim();
      const password = passwordInput.value;
      if (!username || !password) {
        showLoginError("Missing credentials", "Please enter both username and password.");
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = "Signing in...";

      try {
        const res = await apiRequest("/api/auth/login", {
          method: "POST",
          skipAuth: true,
          body: { username: username, password: password }
        });

        if (!res.ok) {
          showLoginError(
            "Sign in failed",
            extractErrorMessage(res.data, "Invalid username or password.")
          );
          return;
        }

        setToken(res.data.access_token);
        window.location.href = "/booking.html";
      } catch (_) {
        showLoginError("Connection error", "Unable to reach the server. Please try again.");
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "Sign in";
      }
    });

    renderDemoAccounts();
    usernameInput.focus();
  }

  // ==================== BOOKING PAGE ====================
  function toLocalISO(dateObj) {
    return (
      dateObj.getFullYear() +
      "-" +
      pad2(dateObj.getMonth() + 1) +
      "-" +
      pad2(dateObj.getDate())
    );
  }

  function parseLocalISO(iso) {
    const parts = iso.split("-").map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function addDaysISO(baseISO, days) {
    const dt = parseLocalISO(baseISO);
    dt.setDate(dt.getDate() + days);
    return toLocalISO(dt);
  }

  function diffDaysISO(fromISO, toISO) {
    return Math.round((parseLocalISO(toISO) - parseLocalISO(fromISO)) / 86400000);
  }

  function minutesToHHMM(totalMin) {
    return pad2(Math.floor(totalMin / 60)) + ":" + pad2(totalMin % 60);
  }

  function formatRange(startMin, endMin) {
    return minutesToHHMM(startMin) + "-" + minutesToHHMM(endMin);
  }

  function formatDuration(mins) {
    if (mins < 60) return mins + " mins";
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    const hLabel = h === 1 ? "1 hr" : h + " hrs";
    return m === 0 ? hLabel : hLabel + " " + m + " mins";
  }

  function formatCreatedTime(isoTimestamp) {
    const dt = new Date(isoTimestamp);
    if (Number.isNaN(dt.getTime())) return "";
    return pad2(dt.getHours()) + ":" + pad2(dt.getMinutes());
  }

  function intervalsOverlap(startA, endA, startB, endB) {
    return startA < endB && startB < endA;
  }

  function initBookingPage() {
    if (!getToken()) {
      window.location.replace("/login.html");
      return;
    }

    const TODAY_ISO = toLocalISO(new Date());
    const CURRENT_WEEK_SUNDAY_ISO = addDaysISO(TODAY_ISO, -parseLocalISO(TODAY_ISO).getDay());

    const state = {
      user: null,
      bookings: [],
      adminFilter: "all",
      weekOffset: 0,
      selectedDate: TODAY_ISO,
      startHour: 9,
      startMin: 0,
      endHour: 10,
      endMin: 0,
      preferredDuration: 60,
      submitting: false,
      editingBookingId: null,
      editDraft: null,
      confirmCancelId: null
    };

    function formatLongDate(iso) {
      const dt = parseLocalISO(iso);
      const base = dt.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
      return iso === TODAY_ISO ? "Today · " + base : base;
    }

    function formatShortDate(iso) {
      if (iso === TODAY_ISO) return "Today";
      return parseLocalISO(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
    }

    function formatStripWeekday(iso) {
      if (iso === TODAY_ISO) return "Today";
      return parseLocalISO(iso).toLocaleDateString("en-US", { weekday: "short" });
    }

    function formatMonthRange(startISO, endISO) {
      const start = parseLocalISO(startISO);
      const end = parseLocalISO(endISO);
      const startMonth = start.toLocaleDateString("en-US", { month: "short" });
      const endMonth = end.toLocaleDateString("en-US", { month: "short" });
      if (start.getFullYear() !== end.getFullYear()) {
        return startMonth + " " + start.getFullYear() + " – " + endMonth + " " + end.getFullYear();
      }
      if (startMonth !== endMonth) {
        return startMonth + " – " + endMonth + " " + end.getFullYear();
      }
      return startMonth + " " + start.getFullYear();
    }

    function isViewingPastDate() {
      return state.selectedDate < TODAY_ISO;
    }

    function startTotalMinutes() {
      return state.startHour * 60 + state.startMin;
    }

    function endTotalMinutes() {
      return state.endHour * 60 + (state.endHour === 24 ? 0 : state.endMin);
    }

    function showBanner(type, title, detail) {
      const banner = document.getElementById("feedback-banner");
      const iconEl = document.getElementById("feedback-icon");
      const titleEl = document.getElementById("feedback-title");
      const detailEl = document.getElementById("feedback-detail");

      banner.className = "banner " + (type === "error" ? "banner-error" : "banner-success");
      iconEl.textContent = "";
      iconEl.appendChild(createIcon(type === "error" ? "alert" : "check", 16));
      titleEl.textContent = title;
      detailEl.textContent = detail;
    }

    function hideBanner() {
      document.getElementById("feedback-banner").classList.add("hidden");
    }

    function handleUnauthorized() {
      clearToken();
      window.location.replace("/login.html");
    }

    function populateSelect(selectEl, values, selected) {
      selectEl.textContent = "";
      values.forEach((v) => {
        const opt = document.createElement("option");
        opt.value = String(v);
        opt.textContent = pad2(v);
        if (v === selected) opt.selected = true;
        selectEl.appendChild(opt);
      });
    }

    function initTimeDropdowns() {
      const hours23 = Array.from({ length: 24 }, (_, i) => i);
      const hours24 = Array.from({ length: 25 }, (_, i) => i);
      populateSelect(document.getElementById("start-hour"), hours23, state.startHour);
      populateSelect(document.getElementById("start-min"), MINUTE_STEPS, state.startMin);
      populateSelect(document.getElementById("end-hour"), hours24, state.endHour);
      populateSelect(document.getElementById("end-min"), MINUTE_STEPS, state.endMin);
    }

    function syncTimeControls() {
      const past = isViewingPastDate();
      const sH = document.getElementById("start-hour");
      const sM = document.getElementById("start-min");
      const eH = document.getElementById("end-hour");
      const eM = document.getElementById("end-min");

      sH.value = String(state.startHour);
      sM.value = String(state.startMin);
      eH.value = String(state.endHour);

      sH.disabled = past;
      sM.disabled = past;
      eH.disabled = past;

      if (state.endHour === 24) {
        state.endMin = 0;
        eM.value = "0";
        eM.disabled = true;
      } else {
        eM.disabled = past;
        eM.value = String(state.endMin);
      }
    }

    function scopedBookings(ignoreAdminMineFilter) {
      const dateScoped = isViewingPastDate()
        ? state.bookings.filter((b) => b.booking_date === state.selectedDate)
        : state.bookings.filter((b) => b.booking_date >= TODAY_ISO);

      const filtered =
        !ignoreAdminMineFilter && state.user && state.user.is_admin && state.adminFilter === "mine"
          ? dateScoped.filter((b) => b.user_id === state.user.id)
          : dateScoped;

      return filtered.slice().sort((a, b) => {
        const d = a.booking_date.localeCompare(b.booking_date);
        if (d !== 0) return d;
        const s = a.start_min - b.start_min;
        return s !== 0 ? s : a.id - b.id;
      });
    }

    function renderHeader() {
      if (!state.user) return;
      document.getElementById("header-avatar").textContent = state.user.username.charAt(0).toUpperCase();
      document.getElementById("header-username").textContent = state.user.username;
      const rolePill = document.getElementById("header-role-pill");
      rolePill.textContent = state.user.is_admin ? "Admin" : "User";
      rolePill.className = state.user.is_admin ? "pill pill-admin" : "pill pill-user";
    }

    function renderDateStrip() {
      const stripStart = addDaysISO(CURRENT_WEEK_SUNDAY_ISO, state.weekOffset * 7);
      const stripEnd = addDaysISO(stripStart, 6);
      document.getElementById("month-range-label").textContent = formatMonthRange(stripStart, stripEnd);
      document.getElementById("jump-date-input").value = state.selectedDate;

      const strip = document.getElementById("date-strip");
      strip.textContent = "";

      const bookedDates = new Set(state.bookings.map((b) => b.booking_date));

      for (let i = 0; i < 7; i++) {
        const iso = addDaysISO(stripStart, i);
        const dt = parseLocalISO(iso);
        const isSelected = iso === state.selectedDate;
        const isPast = iso < TODAY_ISO;
        const isToday = iso === TODAY_ISO;

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "day-pill";
        if (isToday) btn.classList.add("today");
        if (isPast) btn.classList.add("past");
        if (isSelected) btn.classList.add("selected");
        btn.dataset.date = iso;

        const weekdayEl = document.createElement("span");
        weekdayEl.className = "day-weekday";
        weekdayEl.textContent = formatStripWeekday(iso);

        const numEl = document.createElement("span");
        numEl.className = "day-num";
        numEl.textContent = String(dt.getDate());

        const dotEl = document.createElement("span");
        dotEl.className = bookedDates.has(iso) ? "day-dot has-booking" : "day-dot";

        btn.appendChild(weekdayEl);
        btn.appendChild(numEl);
        btn.appendChild(dotEl);

        btn.addEventListener("click", () => {
          state.selectedDate = iso;
          state.editingBookingId = null;
          state.editDraft = null;
          state.confirmCancelId = null;
          renderAll();
        });

        strip.appendChild(btn);
      }
    }

    function renderBusySlots() {
      const section = document.getElementById("busy-slots-section");
      const heading = document.getElementById("busy-slots-heading");
      const chipsWrap = document.getElementById("busy-slots-chips");

      const busy = state.bookings
        .filter((b) => b.booking_date === state.selectedDate)
        .sort((a, b) => a.start_min - b.start_min);

      if (busy.length === 0) {
        section.classList.add("hidden");
        return;
      }

      section.classList.remove("hidden");
      heading.textContent = "Scheduled on " + formatLongDate(state.selectedDate) + ":";
      chipsWrap.textContent = "";

      busy.forEach((b) => {
        const chip = document.createElement("span");
        chip.className = "busy-chip mono";
        chip.appendChild(createIcon("clock", 12));
        const label = document.createElement("span");
        label.textContent = state.user && state.user.is_admin ? b.time_slot + " (" + b.username + ")" : b.time_slot;
        chip.appendChild(label);
        chipsWrap.appendChild(chip);
      });
    }

    function renderDurationPills() {
      const wrap = document.getElementById("duration-pills");
      wrap.textContent = "";
      const past = isViewingPastDate();
      const startTotal = startTotalMinutes();
      const currentDiff = endTotalMinutes() - startTotal;

      QUICK_DURATIONS.forEach((item) => {
        const disabled = past || startTotal + item.mins > 1440;
        const active = !disabled && currentDiff === item.mins;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.disabled = disabled;
        btn.className = active ? "duration-pill active" : "duration-pill";
        btn.textContent = item.label;
        btn.addEventListener("click", () => {
          const targetEnd = Math.min(1440, startTotal + item.mins);
          state.preferredDuration = targetEnd - startTotal;
          state.endHour = Math.floor(targetEnd / 60);
          state.endMin = targetEnd % 60;
          syncTimeControls();
          renderDurationPills();
          renderSelectionSummary();
        });
        wrap.appendChild(btn);
      });
    }

    function renderSelectionSummary() {
      const box = document.getElementById("selection-summary-box");
      const btn = document.getElementById("confirm-booking-btn");
      const label = document.getElementById("confirm-booking-label");
      box.textContent = "";

      if (isViewingPastDate()) {
        box.className = "summary-box summary-past";
        box.appendChild(createIcon("history", 15));
        const text = document.createElement("span");
        text.textContent = "Viewing historical date — Select Today or a future date to book.";
        box.appendChild(text);
        btn.disabled = true;
        label.textContent = "Confirm Booking";
        return;
      }

      const startTotal = startTotalMinutes();
      const endTotal = endTotalMinutes();
      const duration = endTotal - startTotal;

      if (duration < 15) {
        box.className = "summary-box summary-error";
        box.appendChild(createIcon("alert", 15));
        const text = document.createElement("span");
        text.textContent = "End time must be at least 15 minutes after start time.";
        box.appendChild(text);
        btn.disabled = true;
        label.textContent = "Confirm Booking";
        return;
      }

      const rangeText = formatRange(startTotal, endTotal);
      const visibleConflict = state.bookings.find(
        (b) => b.booking_date === state.selectedDate && intervalsOverlap(b.start_min, b.end_min, startTotal, endTotal)
      );

      if (visibleConflict) {
        box.className = "summary-box summary-warning";
        const left = document.createElement("span");
        left.className = "summary-left";
        left.appendChild(createIcon("alert", 14));
        const txt = document.createElement("span");
        txt.textContent = "Overlaps visible booking (" + visibleConflict.time_slot + ")";
        left.appendChild(txt);
        const dur = document.createElement("span");
        dur.className = "mono";
        dur.textContent = formatDuration(duration);
        box.appendChild(left);
        box.appendChild(dur);
      } else {
        box.className = "summary-box";
        const left = document.createElement("span");
        left.className = "summary-left mono";
        left.appendChild(createIcon("clock", 14));
        const txt = document.createElement("span");
        txt.textContent = formatShortDate(state.selectedDate) + " · " + rangeText;
        left.appendChild(txt);
        const dur = document.createElement("span");
        dur.className = "summary-duration";
        dur.textContent = formatDuration(duration);
        box.appendChild(left);
        box.appendChild(dur);
      }

      btn.disabled = state.submitting;
      label.textContent = state.submitting
        ? "Booking..."
        : "Confirm · " + formatShortDate(state.selectedDate) + " · " + rangeText;
    }

    function renderAdminFilters() {
      const group = document.getElementById("admin-filter-group");
      group.textContent = "";

      if (!state.user || !state.user.is_admin) {
        group.classList.add("hidden");
        return;
      }

      group.classList.remove("hidden");
      const scopedAll = scopedBookings(true);
      const allCount = scopedAll.length;
      const mineCount = scopedAll.filter((b) => b.user_id === state.user.id).length;

      [
        { key: "all", label: "All (" + allCount + ")" },
        { key: "mine", label: "Mine (" + mineCount + ")" }
      ].forEach((tab) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = state.adminFilter === tab.key ? "segmented-btn active" : "segmented-btn";
        btn.textContent = tab.label;
        btn.addEventListener("click", () => {
          state.adminFilter = tab.key;
          renderAgenda();
          renderAdminFilters();
        });
        group.appendChild(btn);
      });
    }

    function buildInlineSelect(values, selectedVal, ariaLabel, onChange) {
      const sel = document.createElement("select");
      sel.className = "inline-select mono";
      sel.setAttribute("aria-label", ariaLabel);
      populateSelect(sel, values, selectedVal);
      sel.addEventListener("change", (e) => onChange(Number(e.target.value)));
      return sel;
    }

    function buildBookingCard(booking) {
      const isAdmin = Boolean(state.user && state.user.is_admin);
      const isMine = Boolean(state.user && booking.user_id === state.user.id);
      const isPast = booking.booking_date < TODAY_ISO;
      const isEditing = !isPast && state.editingBookingId === booking.id;
      const isConfirmingCancel = !isPast && state.confirmCancelId === booking.id;

      const card = document.createElement("article");
      card.className = "booking-card";

      const stripe = document.createElement("div");
      stripe.className = isPast ? "card-stripe past" : isMine ? "card-stripe" : "card-stripe other";
      card.appendChild(stripe);

      const content = document.createElement("div");
      content.className = "card-content";

      const info = document.createElement("div");
      info.className = "card-info";

      if (isEditing && state.editDraft) {
        const draft = state.editDraft;
        const editorLabel = document.createElement("span");
        editorLabel.className = "busy-heading";
        editorLabel.textContent = "Reschedule booking #" + booking.id;

        const editor = document.createElement("div");
        editor.className = "inline-editor";

        const dateInput = document.createElement("input");
        dateInput.type = "date";
        dateInput.min = TODAY_ISO;
        dateInput.value = draft.date;
        dateInput.className = "date-jump-input";
        dateInput.addEventListener("change", (e) => {
          draft.date = e.target.value;
        });

        const hours23 = Array.from({ length: 24 }, (_, i) => i);
        const hours24 = Array.from({ length: 25 }, (_, i) => i);

        const sH = buildInlineSelect(hours23, draft.startHour, "Reschedule start hour", (val) => {
          draft.startHour = val;
          renderAgenda();
        });
        const sM = buildInlineSelect(MINUTE_STEPS, draft.startMin, "Reschedule start minute", (val) => {
          draft.startMin = val;
          renderAgenda();
        });
        const eH = buildInlineSelect(hours24, draft.endHour, "Reschedule end hour", (val) => {
          draft.endHour = val;
          if (val === 24) draft.endMin = 0;
          renderAgenda();
        });
        const eM = buildInlineSelect(MINUTE_STEPS, draft.endHour === 24 ? 0 : draft.endMin, "Reschedule end minute", (val) => {
          draft.endMin = val;
          renderAgenda();
        });
        if (draft.endHour === 24) eM.disabled = true;

        const timeGroup = document.createElement("div");
        timeGroup.className = "inline-time-group";
        const c1 = document.createElement("span");
        c1.textContent = ":";
        const dash = document.createElement("span");
        dash.textContent = "–";
        const c2 = document.createElement("span");
        c2.textContent = ":";

        timeGroup.appendChild(sH);
        timeGroup.appendChild(c1);
        timeGroup.appendChild(sM);
        timeGroup.appendChild(dash);
        timeGroup.appendChild(eH);
        timeGroup.appendChild(c2);
        timeGroup.appendChild(eM);

        editor.appendChild(dateInput);
        editor.appendChild(timeGroup);
        info.appendChild(editorLabel);
        info.appendChild(editor);
      } else {
        const timeRow = document.createElement("div");
        timeRow.className = "card-time-row";
        timeRow.appendChild(createIcon("clock", 15));

        const timeText = document.createElement("span");
        timeText.className = "card-time mono";
        timeText.textContent = booking.time_slot;

        const durPill = document.createElement("span");
        durPill.className = "pill pill-muted";
        durPill.textContent = formatDuration(booking.end_min - booking.start_min);

        timeRow.appendChild(timeText);
        timeRow.appendChild(durPill);
        info.appendChild(timeRow);
      }

      const meta = document.createElement("div");
      meta.className = "card-meta";
      const createdTime = formatCreatedTime(booking.created_at);
      const idText = createdTime ? "#" + booking.id + " · Booked " + createdTime : "#" + booking.id;

      // Owner badge is rendered only in Admin view; non-admin users only ever see their own appointments.
      if (isAdmin) {
        const avatar = document.createElement("span");
        avatar.className = isMine ? "avatar sm" : "avatar sm secondary";
        avatar.textContent = booking.username.charAt(0).toUpperCase();

        const owner = document.createElement("span");
        owner.className = "card-owner";
        owner.textContent = isMine ? booking.username + " (You)" : booking.username;

        const details = document.createElement("span");
        details.textContent = "· " + idText;

        meta.appendChild(avatar);
        meta.appendChild(owner);
        meta.appendChild(details);
      } else {
        const details = document.createElement("span");
        details.textContent = idText;
        meta.appendChild(details);
      }

      info.appendChild(meta);
      content.appendChild(info);

      const actions = document.createElement("div");
      actions.className = "card-actions";

      if (isPast) {
        const pastBadge = document.createElement("span");
        pastBadge.className = "pill pill-muted";
        pastBadge.textContent = "Past";
        actions.appendChild(pastBadge);
      } else if (isEditing) {
        const saveBtn = document.createElement("button");
        saveBtn.type = "button";
        saveBtn.className = "btn btn-primary btn-sm";
        saveBtn.textContent = "Save";
        saveBtn.addEventListener("click", () => handleSaveReschedule(booking.id));

        const cancelEditBtn = document.createElement("button");
        cancelEditBtn.type = "button";
        cancelEditBtn.className = "btn btn-outline btn-sm";
        cancelEditBtn.textContent = "Cancel";
        cancelEditBtn.addEventListener("click", () => {
          state.editingBookingId = null;
          state.editDraft = null;
          renderAgenda();
        });

        actions.appendChild(saveBtn);
        actions.appendChild(cancelEditBtn);
      } else if (isConfirmingCancel) {
        const prompt = document.createElement("span");
        prompt.className = "confirm-prompt";
        prompt.textContent = "Cancel slot?";

        const yesBtn = document.createElement("button");
        yesBtn.type = "button";
        yesBtn.className = "btn btn-danger-outline btn-sm";
        yesBtn.textContent = "Yes";
        yesBtn.addEventListener("click", () => handleDeleteBooking(booking.id));

        const noBtn = document.createElement("button");
        noBtn.type = "button";
        noBtn.className = "btn btn-outline btn-sm";
        noBtn.textContent = "No";
        noBtn.addEventListener("click", () => {
          state.confirmCancelId = null;
          renderAgenda();
        });

        actions.appendChild(prompt);
        actions.appendChild(yesBtn);
        actions.appendChild(noBtn);
      } else {
        const reschedBtn = document.createElement("button");
        reschedBtn.type = "button";
        reschedBtn.className = "btn btn-outline btn-sm";
        reschedBtn.appendChild(createIcon("edit", 13));
        const reschedLabel = document.createElement("span");
        reschedLabel.textContent = "Reschedule";
        reschedBtn.appendChild(reschedLabel);
        reschedBtn.addEventListener("click", () => {
          state.editingBookingId = booking.id;
          state.editDraft = {
            date: booking.booking_date,
            startHour: Math.floor(booking.start_min / 60),
            startMin: booking.start_min % 60,
            endHour: Math.floor(booking.end_min / 60),
            endMin: booking.end_min % 60
          };
          state.confirmCancelId = null;
          renderAgenda();
        });

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "btn btn-danger-outline btn-sm";
        delBtn.appendChild(createIcon("trash", 13));
        const delLabel = document.createElement("span");
        delLabel.textContent = "Cancel";
        delBtn.appendChild(delLabel);
        delBtn.addEventListener("click", () => {
          state.confirmCancelId = booking.id;
          state.editingBookingId = null;
          state.editDraft = null;
          renderAgenda();
        });

        actions.appendChild(reschedBtn);
        actions.appendChild(delBtn);
      }

      content.appendChild(actions);
      card.appendChild(content);
      return card;
    }

    function renderAgenda() {
      const titleEl = document.getElementById("agenda-title");
      const countEl = document.getElementById("agenda-count");
      const listEl = document.getElementById("agenda-list");

      const pastMode = isViewingPastDate();
      const items = scopedBookings(false);

      if (pastMode) {
        titleEl.textContent = "Historical · " + formatLongDate(state.selectedDate);
      } else {
        titleEl.textContent =
          state.user && state.user.is_admin ? "All Upcoming Appointments" : "My Upcoming Appointments";
      }

      countEl.textContent = items.length + (items.length === 1 ? " booking" : " bookings");
      listEl.textContent = "";

      if (items.length === 0) {
        const empty = document.createElement("div");
        empty.className = "empty-state";

        const iconWrap = document.createElement("div");
        iconWrap.className = "empty-icon";
        iconWrap.appendChild(createIcon("calendar", 20));

        const title = document.createElement("p");
        title.className = "empty-title";
        title.textContent = pastMode
          ? "No appointments recorded on this date"
          : "No upcoming appointments scheduled";

        const sub = document.createElement("p");
        sub.className = "empty-sub";
        sub.textContent = pastMode
          ? "Select another highlighted date to view history, or click Today to book a new appointment."
          : "Choose a date and 24-hour time range on the left to schedule your appointment.";

        empty.appendChild(iconWrap);
        empty.appendChild(title);
        empty.appendChild(sub);
        listEl.appendChild(empty);
        return;
      }

      const groups = new Map();
      items.forEach((b) => {
        if (!groups.has(b.booking_date)) groups.set(b.booking_date, []);
        groups.get(b.booking_date).push(b);
      });

      groups.forEach((groupBookings, dateISO) => {
        const groupEl = document.createElement("div");
        groupEl.className = "date-group";

        if (!pastMode) {
          const header = document.createElement("div");
          header.className = "date-group-header";

          const dateLabel = document.createElement("span");
          dateLabel.className = dateISO === TODAY_ISO ? "date-group-label today" : "date-group-label";
          dateLabel.textContent = formatLongDate(dateISO);

          const line = document.createElement("div");
          line.className = "date-group-line";

          header.appendChild(dateLabel);
          header.appendChild(line);
          groupEl.appendChild(header);
        }

        groupBookings.forEach((booking) => {
          groupEl.appendChild(buildBookingCard(booking));
        });

        listEl.appendChild(groupEl);
      });
    }

    function renderAll() {
      renderHeader();
      renderDateStrip();
      renderBusySlots();
      syncTimeControls();
      renderDurationPills();
      renderSelectionSummary();
      renderAdminFilters();
      renderAgenda();
    }

    async function loadBookings() {
      const res = await apiRequest("/api/bookings");
      if (res.status === 401) {
        handleUnauthorized();
        return;
      }
      if (!res.ok) {
        showBanner("error", "Failed to load bookings", extractErrorMessage(res.data, "Please refresh."));
        return;
      }
      state.bookings = res.data || [];
      renderAll();
    }

    async function handleCreateBooking() {
      const startTotal = startTotalMinutes();
      const endTotal = endTotalMinutes();
      if (isViewingPastDate() || endTotal - startTotal < 15) return;

      const rangeText = formatRange(startTotal, endTotal);
      state.submitting = true;
      renderSelectionSummary();

      try {
        const res = await apiRequest("/api/bookings", {
          method: "POST",
          body: { booking_date: state.selectedDate, time_slot: rangeText }
        });

        if (res.status === 401) {
          handleUnauthorized();
          return;
        }
        if (!res.ok) {
          showBanner(
            "error",
            res.status === 409 ? "Time slot unavailable (409 Conflict)" : "Could not create booking",
            extractErrorMessage(res.data, "Please choose another time slot.")
          );
          return;
        }

        showBanner(
          "success",
          "Appointment booked",
          "Confirmed " + res.data.time_slot + " on " + formatLongDate(res.data.booking_date) + " (#" + res.data.id + ")."
        );
        await loadBookings();
      } catch (_) {
        showBanner("error", "Connection error", "Unable to reach the server.");
      } finally {
        state.submitting = false;
        renderSelectionSummary();
      }
    }

    async function handleSaveReschedule(bookingId) {
      const draft = state.editDraft;
      if (!draft || !draft.date) return;

      const startTotal = draft.startHour * 60 + draft.startMin;
      const endTotal = draft.endHour * 60 + (draft.endHour === 24 ? 0 : draft.endMin);
      if (endTotal - startTotal < 15) {
        showBanner("error", "Invalid time range", "End time must be at least 15 minutes after start time.");
        return;
      }

      const rangeText = formatRange(startTotal, endTotal);
      try {
        const res = await apiRequest("/api/bookings/" + bookingId, {
          method: "PUT",
          body: { booking_date: draft.date, time_slot: rangeText }
        });

        if (res.status === 401) {
          handleUnauthorized();
          return;
        }
        if (!res.ok) {
          showBanner(
            "error",
            res.status === 409 ? "Time slot unavailable (409 Conflict)" : "Could not reschedule booking",
            extractErrorMessage(res.data, "Please choose another date or time.")
          );
          return;
        }

        state.editingBookingId = null;
        state.editDraft = null;
        showBanner(
          "success",
          "Appointment rescheduled",
          "Updated booking #" + bookingId + " to " + formatLongDate(res.data.booking_date) + " · " + res.data.time_slot + "."
        );
        await loadBookings();
      } catch (_) {
        showBanner("error", "Connection error", "Unable to reach the server.");
      }
    }

    async function handleDeleteBooking(bookingId) {
      try {
        const res = await apiRequest("/api/bookings/" + bookingId, { method: "DELETE" });
        if (res.status === 401) {
          handleUnauthorized();
          return;
        }
        if (!res.ok) {
          showBanner(
            "error",
            "Could not cancel booking",
            extractErrorMessage(res.data, "Unable to cancel this booking.")
          );
          return;
        }

        state.confirmCancelId = null;
        if (state.editingBookingId === bookingId) {
          state.editingBookingId = null;
          state.editDraft = null;
        }
        showBanner("success", "Appointment cancelled", "Booking #" + bookingId + " has been cancelled.");
        await loadBookings();
      } catch (_) {
        showBanner("error", "Connection error", "Unable to reach the server.");
      }
    }

    function handleStartChange() {
      const startTotal = startTotalMinutes();
      const targetEnd = Math.min(1440, startTotal + Math.max(15, state.preferredDuration));
      state.endHour = Math.floor(targetEnd / 60);
      state.endMin = targetEnd % 60;
      syncTimeControls();
      renderDurationPills();
      renderSelectionSummary();
    }

    function handleEndChange() {
      if (state.endHour === 24) state.endMin = 0;
      const diff = endTotalMinutes() - startTotalMinutes();
      if (diff >= 15) state.preferredDuration = diff;
      syncTimeControls();
      renderDurationPills();
      renderSelectionSummary();
    }

    document.getElementById("start-hour").addEventListener("change", (e) => {
      state.startHour = Number(e.target.value);
      handleStartChange();
    });
    document.getElementById("start-min").addEventListener("change", (e) => {
      state.startMin = Number(e.target.value);
      handleStartChange();
    });
    document.getElementById("end-hour").addEventListener("change", (e) => {
      state.endHour = Number(e.target.value);
      handleEndChange();
    });
    document.getElementById("end-min").addEventListener("change", (e) => {
      state.endMin = Number(e.target.value);
      handleEndChange();
    });

    document.getElementById("today-btn").addEventListener("click", () => {
      state.weekOffset = 0;
      state.selectedDate = TODAY_ISO;
      state.editingBookingId = null;
      state.editDraft = null;
      state.confirmCancelId = null;
      renderAll();
    });

    document.getElementById("prev-week-btn").addEventListener("click", () => {
      state.weekOffset -= 1;
      state.selectedDate = addDaysISO(CURRENT_WEEK_SUNDAY_ISO, state.weekOffset * 7);
      state.editingBookingId = null;
      state.editDraft = null;
      state.confirmCancelId = null;
      renderAll();
    });

    document.getElementById("next-week-btn").addEventListener("click", () => {
      state.weekOffset += 1;
      state.selectedDate = addDaysISO(CURRENT_WEEK_SUNDAY_ISO, state.weekOffset * 7);
      state.editingBookingId = null;
      state.editDraft = null;
      state.confirmCancelId = null;
      renderAll();
    });

    document.getElementById("jump-date-input").addEventListener("change", (e) => {
      const picked = e.target.value;
      if (!picked) return;
      state.selectedDate = picked;
      state.weekOffset = Math.floor(diffDaysISO(CURRENT_WEEK_SUNDAY_ISO, picked) / 7);
      state.editingBookingId = null;
      state.editDraft = null;
      state.confirmCancelId = null;
      renderAll();
    });

    document.getElementById("confirm-booking-btn").addEventListener("click", handleCreateBooking);
    document.getElementById("feedback-dismiss").addEventListener("click", hideBanner);
    document.getElementById("signout-btn").addEventListener("click", () => {
      clearToken();
      window.location.replace("/login.html");
    });

    initTimeDropdowns();

    apiRequest("/api/auth/me").then((res) => {
      if (!res.ok) {
        handleUnauthorized();
        return;
      }
      state.user = res.data;
      loadBookings();
    });
  }

  const page = document.body.dataset.page;
  if (page === "login") {
    initLoginPage();
  } else if (page === "booking") {
    initBookingPage();
  }
})();
