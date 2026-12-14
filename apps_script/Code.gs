/**
 * Daily Job & Deadline Notifier (Google Apps Script)
 * Runs 100% in Google's cloud on a daily time-driven trigger.
 *
 * Attach this script to:
 *   Job & Placement Tracker - Avik Ganguly
 *   https://docs.google.com/spreadsheets/d/1klockYUz3i-FNlEX0WYBCOGZarrZTSItbTTN2csoud0/edit
 */

const CONFIG = {
  NTFY_URL: "https://ntfy.sh/avik-jobs-7e4b9c2a1f",
  SHEET_URL: "https://docs.google.com/spreadsheets/d/1klockYUz3i-FNlEX0WYBCOGZarrZTSItbTTN2csoud0/edit",
  PROCESSED_LABEL: "JobTracker/Processed",
  TIMEZONE: "Asia/Kolkata",
  GMAIL_QUERY:
    '(from:joinsuperset.com OR from:techjapan.work OR from:unstop.news OR from:unstop.com OR subject:(job OR internship OR placement OR hiring OR "recruitment drive" OR hackathon)) newer_than:2d -label:JobTracker-Processed',
  TECH_KEYWORDS: [
    "software", "sde", "developer", "backend", "frontend", "full stack", "fullstack",
    "web", "python", "java", "embedded", "hardware", "robotics", "arduino", "esp32",
    "drone", "simulation", "ai", "ml", "machine learning", "data", "devops",
    "vulnerability", "security", "techathon", "hackathon", "ppi", "futureskills",
    "talendy", "superset", "revature", "synra"
  ],
  SKIP_KEYWORDS: [
    "business development associate", "college outreach", "talent acquisition",
    "interior design", "content intern", "sales development"
  ]
};

/**
 * Main daily function — triggered every day at 8:00 AM IST.
 */
function runDailyJobCheck() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const label = getOrCreateLabel_(CONFIG.PROCESSED_LABEL);
  const threads = GmailApp.search(CONFIG.GMAIL_QUERY, 0, 30);

  const newItems = [];

  for (const thread of threads) {
    const messages = thread.getMessages();
    const latest = messages[messages.length - 1];
    const subject = (latest.getSubject() || "").trim();
    const from = (latest.getFrom() || "").trim();
    const body = (latest.getPlainBody() || "").slice(0, 4000);
    const combined = (subject + "\n" + body).toLowerCase();

    if (shouldSkip_(combined) || !isRelevant_(combined)) {
      thread.addLabel(label);
      continue;
    }

    const tabName = classifyTab_(from.toLowerCase(), combined);
    const deadlineDate = extractDeadlineDate_(subject + " " + body);
    const deadlineStr = deadlineDate
      ? Utilities.formatDate(deadlineDate, CONFIG.TIMEZONE, "yyyy-MM-dd")
      : "Check Email / Portal";
    const portalLink = extractFirstPortalLink_(body, from);
    const sourceAcct = extractForwardedAccount_(latest) || Session.getActiveUser().getEmail();
    const resume = pickResume_(combined);

    const added = appendToSheetIfNew_(ss, tabName, {
      company: extractCompany_(subject, from),
      role: subject,
      category: tabName,
      comp: "-",
      deadline: deadlineStr,
      status: "Open",
      account: sourceAcct,
      link: portalLink,
      resume: resume,
      notes: "Auto-logged by Apps Script on " + Utilities.formatDate(new Date(), CONFIG.TIMEZONE, "yyyy-MM-dd")
    });

    if (added) {
      newItems.push(subject);
      if (deadlineDate) {
        createCalendarReminders_(subject, deadlineDate, portalLink, resume);
      }
    }

    thread.addLabel(label);
  }

  const upcoming = getTodayAndTomorrowCalendarSummary_();
  sendDailyPush_(newItems, upcoming);
}

/**
 * Run this ONCE from the Apps Script editor to install the daily 8:00 AM IST trigger.
 */
function setupDailyTrigger() {
  const existing = ScriptApp.getProjectTriggers();
  for (const t of existing) {
    if (t.getHandlerFunction() === "runDailyJobCheck") {
      ScriptApp.deleteTrigger(t);
    }
  }
  ScriptApp.newTrigger("runDailyJobCheck")
    .timeBased()
    .everyDays(1)
    .atHour(8)
    .inTimezone(CONFIG.TIMEZONE)
    .create();
  Logger.log("Daily 8:00 AM IST trigger created for runDailyJobCheck.");
}

/**
 * Run this ONCE to verify ntfy.sh push notifications from Google's cloud.
 */
function sendTestPush() {
  postNtfy_(
    "Cloud Notifier Active!",
    "Google Apps Script is connected and will notify you daily at 8:00 AM IST.",
    "high"
  );
}

// --- Helpers ---

function shouldSkip_(text) {
  return CONFIG.SKIP_KEYWORDS.some((kw) => text.includes(kw));
}

function isRelevant_(text) {
  return CONFIG.TECH_KEYWORDS.some((kw) => text.includes(kw));
}

function classifyTab_(fromLower, text) {
  if (fromLower.includes("joinsuperset.com")) {
    if (text.includes("intern")) return "Internships";
    return "Campus Placement";
  }
  if (text.includes("hackathon") || text.includes("techathon") || text.includes("competition") || text.includes("seminar")) {
    return "Off-Campus Placements";
  }
  if (text.includes("intern")) {
    return "Internships";
  }
  return "Permanent Jobs";
}

function pickResume_(text) {
  if (text.includes("embedded") || text.includes("hardware") || text.includes("robotics") || text.includes("drone") || text.includes("arduino") || text.includes("esp32")) {
    return "Avik_Ganguly_Hardware_Robotics.pdf";
  }
  if (text.includes("software") || text.includes("developer") || text.includes("sde") || text.includes("backend") || text.includes("frontend") || text.includes("ai") || text.includes("ml")) {
    return "Avik_Ganguly_Software.pdf";
  }
  return "Avik_Ganguly_Combined_No_Photo.pdf";
}

function extractCompany_(subject, from) {
  const supersetMatch = subject.match(/Open for application\s*-\s*([^']+)'s/i);
  if (supersetMatch) return supersetMatch[1].trim();
  const noticeMatch = subject.match(/Registration for\s+([^-]+)/i);
  if (noticeMatch) return noticeMatch[1].trim();
  const fromName = from.split("<")[0].replace(/"/g, "").trim();
  return fromName || "See Subject";
}

function extractFirstPortalLink_(body, from) {
  if (from.toLowerCase().includes("joinsuperset.com")) return "https://app.joinsuperset.com/";
  if (from.toLowerCase().includes("techjapan.work")) return "https://hub.techjapan.work/";
  if (from.toLowerCase().includes("unstop")) return "https://unstop.com/";
  const m = body.match(/https?:\/\/[^\s)>\]]+/i);
  return m ? m[0] : "Check Email";
}

function extractForwardedAccount_(msg) {
  const to = (msg.getTo() || "").toLowerCase();
  if (to.includes("2330149@kiit.ac.in")) return "2330149@kiit.ac.in";
  if (to.includes("avikgangulyoff@gmail.com")) return "avikgangulyoff@gmail.com";
  if (to.includes("avikganguly695@gmail.com")) return "avikganguly695@gmail.com";
  return "avikgangopadhyay695@gmail.com";
}

function extractDeadlineDate_(text) {
  const months = {
    jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3,
    may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7,
    sep: 8, sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11
  };
  const m1 = text.match(/(?:deadline|last date|register by|apply by)[^\n]{0,40}?(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,9})[\s',]*(\d{4})?/i);
  if (m1 && months[m1[2].toLowerCase()] !== undefined) {
    const day = parseInt(m1[1], 10);
    const mon = months[m1[2].toLowerCase()];
    const yr = m1[3] ? parseInt(m1[3], 10) : new Date().getFullYear();
    return new Date(yr, mon, day);
  }
  return null;
}

function appendToSheetIfNew_(ss, tabName, item) {
  const sheet = ss.getSheetByName(tabName);
  if (!sheet) return false;
  const lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    const existing = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
    for (const row of existing) {
      if (String(row[1]).trim() === item.role.trim()) {
        return false;
      }
    }
  }

  if (tabName === "Internships") {
    sheet.appendRow([
      item.company, item.role, "Tech / Auto-Detected", item.comp, "Check Email",
      item.deadline, item.status, item.account, item.link, item.resume, item.notes,
      item.shortlisted || "Not Applied Yet"
    ]);
  } else if (tabName === "Permanent Jobs") {
    sheet.appendRow([
      item.company, item.role, "Tech / Auto-Detected", item.comp, "-",
      "2027 Batch", item.deadline, item.status, item.account, item.link, item.resume, item.notes,
      item.shortlisted || "Not Applied Yet"
    ]);
  } else {
    sheet.appendRow([
      item.company, item.role, item.category, item.comp,
      item.deadline, item.status, item.account, item.link, item.resume, item.notes,
      item.shortlisted || "Not Applied Yet"
    ]);
  }
  return true;
}

function createCalendarReminders_(title, deadlineDate, link, resume) {
  const cal = CalendarApp.getDefaultCalendar();
  const sameDayStart = new Date(deadlineDate.getFullYear(), deadlineDate.getMonth(), deadlineDate.getDate(), 8, 30, 0);
  const sameDayEnd = new Date(deadlineDate.getFullYear(), deadlineDate.getMonth(), deadlineDate.getDate(), 9, 0, 0);
  const dayBeforeStart = new Date(sameDayStart.getTime() - 24 * 60 * 60 * 1000);
  const dayBeforeEnd = new Date(sameDayEnd.getTime() - 24 * 60 * 60 * 1000);

  const desc = `Portal: ${link}\nRecommended Resume: ${resume}`;
  const sameDayTitle = `[DEADLINE TODAY] ${title}`;
  const dayBeforeTitle = `[REMINDER - Tomorrow] ${title}`;

  if (cal.getEvents(sameDayStart, sameDayEnd, { search: title }).length === 0) {
    cal.createEvent(sameDayTitle, sameDayStart, sameDayEnd, { description: desc });
  }
  if (cal.getEvents(dayBeforeStart, dayBeforeEnd, { search: title }).length === 0) {
    cal.createEvent(dayBeforeTitle, dayBeforeStart, dayBeforeEnd, { description: desc });
  }
}

function getTodayAndTomorrowCalendarSummary_() {
  const cal = CalendarApp.getDefaultCalendar();
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  const end = new Date(start.getTime() + 2 * 24 * 60 * 60 * 1000);
  const events = cal.getEvents(start, end);
  return events
    .map((e) => e.getTitle())
    .filter((t) => t.startsWith("[DEADLINE") || t.startsWith("[REMINDER") || t.startsWith("[TEST") || t.startsWith("[EVENT"));
}

function sendDailyPush_(newItems, upcomingEvents) {
  if (newItems.length === 0 && upcomingEvents.length === 0) {
    return;
  }
  const parts = [];
  if (newItems.length > 0) {
    parts.push(`New (${newItems.length}): ` + newItems.slice(0, 3).join("; "));
  }
  if (upcomingEvents.length > 0) {
    parts.push(`Deadlines: ` + upcomingEvents.slice(0, 4).join(" | "));
  }
  postNtfy_("Daily Job & Deadline Alert", parts.join("\n"), "high");
}

function postNtfy_(title, message, priority) {
  UrlFetchApp.fetch(CONFIG.NTFY_URL, {
    method: "post",
    payload: message,
    headers: {
      Title: title,
      Priority: priority || "default",
      Tags: "briefcase,bell",
      Click: CONFIG.SHEET_URL
    }
  });
}

function getOrCreateLabel_(name) {
  return GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name);
}
