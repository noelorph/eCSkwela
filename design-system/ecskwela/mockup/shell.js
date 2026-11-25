// Shared mockup frame: one icon sprite, one brand, one sidebar, one drawer for every role.
// Mirrors src/components/student/student-shell.tsx so mockups show what is built.

const ICONS = {
  home: '<path d="M3.5 10.5 12 3.5l8.5 7V20a.5.5 0 0 1-.5.5h-5v-6h-6v6H4a.5.5 0 0 1-.5-.5z"/>',
  courses: '<path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v14H7.5A2.5 2.5 0 0 0 5 19.5z"/><path d="M5 19.5A2.5 2.5 0 0 0 7.5 22H19v-5"/>',
  diagnostic: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="0.75"/>',
  saved: '<path d="M6.5 3.5h11v17L12 16.5l-5.5 4z"/>',
  "saved-filled": '<path d="M6.5 3.5h11v17L12 16.5l-5.5 4z" fill="currentColor"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M15.5 4.8a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/>',
  signout: '<path d="M9.5 3.5h-5v17h5"/><path d="M15 7.5 19.5 12 15 16.5"/><path d="M19.5 12h-11"/>',
  arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  "arrow-left": '<path d="M19 12H5"/><path d="m11 6-6 6 6 6"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  award: '<circle cx="12" cy="9" r="5.5"/><path d="M8.5 13.5 7 21l5-2.75L17 21l-1.5-7.5"/>',
  path: '<circle cx="6" cy="18.5" r="2"/><circle cx="18" cy="5.5" r="2"/><path d="M8 18.5h7.5a3.25 3.25 0 0 0 0-6.5h-7a3.25 3.25 0 0 1 0-6.5H16"/>',
  layers: '<path d="m12 3.5 8.5 4.5-8.5 4.5L3.5 8z"/><path d="m3.5 12.5 8.5 4.5 8.5-4.5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>',
  alert: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5.5M12 16.5h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  inbox: '<path d="M3.5 13.5 6 5h12l2.5 8.5V19a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1z"/><path d="M3.5 13.5H9l1 2h4l1-2h5.5"/>',
  chevron: '<path d="m7 10 5 5 5-5"/>',
  lock: '<rect x="5" y="11" width="14" height="9.5" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
};

const NAV = {
  student: [
    ["home", "/student", "Home", "home"],
    ["courses", "/student/courses", "Courses", "courses"],
    ["diagnostic", "/student/diagnostic", "Diagnostic", "diagnostic"],
    ["saved", "/student/courses?view=saved", "Saved", "saved"],
  ],
  professor: [
    ["home", "/professor", "Home", "home"],
    ["new-course", "/professor/courses/new", "New course", "plus"],
  ],
  admin: [
    ["home", "/admin", "Overview", "home"],
    ["applications", "/admin/applications", "Applications", "inbox"],
  ],
};

export const icon = (name, cls = "") => `<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

function sprite() {
  const symbols = Object.entries(ICONS).map(([name, body]) => `<symbol id="i-${name}" viewBox="0 0 24 24">${body}</symbol>`).join("");
  return `<svg width="0" height="0" style="position:absolute" aria-hidden="true">${symbols}</svg>`;
}

export function injectIcons() {
  document.body.insertAdjacentHTML("afterbegin", sprite());
}

const brand = (role) =>
  `<a class="brand" href="/${role}"><span class="brand-mark" aria-hidden="true">&lt;/&gt;</span><span class="brand-text">eCSkwela</span><span class="brand-role">${role}</span></a>`;

const navLinks = (role, current) => `
  <p class="nav-label" aria-hidden="true">Navigate</p>
  <ul class="nav">
    ${NAV[role].map(([key, href, label, glyph]) =>
      `<li><a class="nav-link" href="${href}"${key === current ? ' aria-current="page"' : ""}>${icon(glyph)}${label}</a></li>`).join("")}
  </ul>`;

const accountBlock = (account) => `
  <div class="sidebar-account">
    <div class="account-identity">
      <span class="avatar" aria-hidden="true">${account.initials}</span>
      <div class="identity-text">
        <p class="account-name">${account.name}</p>
        <p class="account-email">${account.email}</p>
      </div>
    </div>
    <button class="account-menu-trigger" type="button" aria-expanded="false">Account menu</button>
  </div>`;

/** Renders the signed-in frame. `main` is the page content HTML. */
export function renderShell({ role, current, account, main }) {
  injectIcons();
  document.getElementById("app").innerHTML = `
    <div class="shell">
      <header class="sidebar">
        ${brand(role)}
        <nav aria-label="${role[0].toUpperCase() + role.slice(1)}">${navLinks(role, current)}</nav>
        ${accountBlock(account)}
        <button class="menu-button" type="button" aria-label="Open navigation" aria-haspopup="dialog">${icon("menu")}</button>
      </header>
      <main class="content"><div class="content-inner">${main}</div></main>
    </div>
    <dialog class="drawer" aria-label="Navigation">
      ${brand(role)}
      <nav aria-label="${role}">${navLinks(role, current)}</nav>
      <button class="drawer-close" type="button" aria-label="Close navigation" autofocus>${icon("close")}</button>
    </dialog>`;
  if (new URLSearchParams(location.search).get("drawer") === "open") document.querySelector(".drawer").showModal();
}

/** Renders a public page: brand bar and a centred panel, no sidebar. */
export function renderPublic({ main }) {
  injectIcons();
  document.getElementById("app").innerHTML = `
    <div class="public">
      <header class="public-bar">${brand("student").replace(/<span class="brand-role">.*?<\/span>/, "").replace('href="/student"', 'href="/"')}</header>
      <main class="public-main">${main}</main>
    </div>`;
}

export const SAMPLE_ACCOUNT = {
  student: { initials: "JC", name: "Juan Dela Cruz", email: "juan.delacruz@university.edu.ph" },
  professor: { initials: "MR", name: "Maria Reyes", email: "m.reyes@university.edu.ph" },
  admin: { initials: "AS", name: "Ana Santos", email: "a.santos@university.edu.ph" },
};
