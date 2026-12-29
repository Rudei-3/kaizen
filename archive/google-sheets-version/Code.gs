/**
 * Kaizen '27 Campus Ambassador portal: server side.
 * Lives inside a Google Sheet (Extensions > Apps Script). The Sheet is the database.
 *
 * SECURITY: any top-level function WITHOUT a trailing underscore can be called by any
 * visitor through google.script.run. Only doGet, api, onOpen and setup may be public.
 */

/* ---------- Tabs ---------- */

var SCHEMA = {
  Settings: ['key', 'value', 'about'],
  Team: ['email', 'name', 'role', 'active', 'hash', 'resetHash', 'resetAt'],
  Ambassadors: ['id', 'code', 'name', 'college', 'year', 'phone', 'email', 'instagram', 'followers', 'why', 'status',
    'appliedAt', 'decidedAt', 'decidedBy', 'hash', 'resetHash', 'resetAt'],
  Registrations: ['key', 'competition', 'name', 'email', 'phone', 'college', 'team', 'size', 'memberEmails', 'memberPhones',
    'rawCode', 'ambId', 'status', 'flag', 'suggest', 'locked', 'attended', 'importedAt', 'decidedBy'],
  Points_Log: ['at', 'ambId', 'source', 'ref', 'points', 'by', 'note'],
  Tasks: ['id', 'title', 'type', 'brief', 'link', 'opens', 'due', 'weekly', 'points', 'active'],
  Submissions: ['id', 'ambId', 'taskId', 'type', 'link', 'fileId', 'fileHash', 'note', 'at', 'day', 'status', 'score1', 'by1',
    'score2', 'by2', 'points', 'reason', 'reviewedAt', 'flag', 'spot'],
  Claims: ['id', 'ambId', 'email', 'competition', 'at', 'status', 'by', 'reason'],
  Kit: ['id', 'title', 'kind', 'url', 'caption', 'active'],
  Notices: ['id', 'at', 'text', 'by']
};
var NUMERIC = { size: 1, points: 1, score1: 1, score2: 1, followers: 1 };

var DEFAULTS = [
  ['FEST_NAME', "Kaizen '27", 'Shown across the portal'],
  ['FEST_DATES', '', 'Shown on the public page once filled in'],
  ['APPLY_OPEN', 'yes', 'yes or no'],
  ['UNSTOP_URL', '', 'Main Unstop link that ambassadors share'],
  ['WHATSAPP_URL', '', 'WhatsApp community invite, shown only after login'],
  ['CONTACT', '', 'Contact line on the public page'],
  ['TARGET_REGS', 500, 'Registration target shown to the team'],
  ['REG', 10, 'Points: valid registration'],
  ['TEAM_EXTRA', 5, 'Points: each extra team member'],
  ['ATTEND', 10, 'Points: referred registration attends the fest'],
  ['STORY', 3, 'Points: Instagram story'],
  ['STORY_CAP', 1, 'Stories per day'],
  ['REPOST', 8, 'Points: feed post or reel repost'],
  ['REPOST_CAP', 3, 'Reposts per week'],
  ['REEL_MIN', 15, 'Points: lowest score for an original reel'],
  ['REEL_MAX', 25, 'Points: highest score for an original reel'],
  ['REEL_CAP', 2, 'Original reels per week'],
  ['GROUP', 2, 'Points: group share'],
  ['GROUP_CAP', 5, 'Group shares per week'],
  ['PARTNER', 30, 'Points: partner society or NSS unit'],
  ['WEEK_BONUS', 10, "Points: finishing all of a week's tasks"],
  ['CERT_MIN', 50, 'Points needed for a certificate'],
  ['TOP_N', 10, 'How many get excellence certificates and recommendation letters'],
  ['SPOT_PCT', 20, 'Percent of group shares picked for a spot check']
];

var DEFAULT_TASKS = [
  ['T1', 'Share a Kaizen story', 'STORY', 'Post a story that tags @kaizen.iitd, then upload a screenshot the same day.'],
  ['T2', 'Repost a Kaizen reel or post', 'REPOST', 'Share it to your own feed from a public account and paste the link.'],
  ['T3', 'Make an original reel', 'REEL', 'Any format. Two reviewers score it on reach, quality and message.'],
  ['T4', 'Share in a college group', 'GROUP', 'Upload a screenshot that shows the group name and member count.'],
  ['T5', 'Bring in a society or NSS unit', 'PARTNER', 'Send us the contact person. The team lead calls to confirm.']
];

/* ---------- Clock (IST everywhere) ---------- */

function nowMs_() { return Date.now(); }
function stamp_(ms) { return new Date((ms || nowMs_()) + 19800000).toISOString().slice(0, 19).replace('T', ' '); }
function today_() { return stamp_().slice(0, 10); }
function monday_(day) {
  var d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
  return d.toISOString().slice(0, 10);
}

/* ---------- Sheet access ---------- */

var DB_ = {};
var BOOK_ = null;

function book_() {
  if (BOOK_) return BOOK_;
  var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) throw new Error('The portal is not set up yet. Run setup from the Apps Script editor.');
  return (BOOK_ = SpreadsheetApp.openById(id));
}

/** Loads a tab once per request. Edit the row objects freely; flush_ writes back what changed. */
function T_(name) {
  if (DB_[name]) return DB_[name];
  var sheet = book_().getSheetByName(name);
  if (!sheet) throw new Error('The "' + name + '" tab is missing. Run setup again.');
  var values = sheet.getDataRange().getValues();
  var head = values[0].map(String);
  SCHEMA[name].forEach(function (c) {
    if (head.indexOf(c) < 0) throw new Error('The "' + name + '" tab has lost its "' + c + '" column.');
  });
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    if (values[i].join('') === '') continue;
    var o = {};
    head.forEach(function (c, j) { if (c) o[c] = read_(c, values[i][j]); });
    Object.defineProperty(o, '_row', { value: i + 1 });
    Object.defineProperty(o, '_was', { value: JSON.stringify(o) });
    rows.push(o);
  }
  return (DB_[name] = { sheet: sheet, head: head, rows: rows });
}
function read_(col, v) {
  if (NUMERIC[col]) return v === '' ? '' : Number(v) || 0;
  if (v instanceof Date || Object.prototype.toString.call(v) === '[object Date]') {
    var s = stamp_(v.getTime());
    return s.slice(11) === '00:00:00' ? s.slice(0, 10) : s;
  }
  return String(v).replace(/^'/, '');
}
/** Text gets a leading apostrophe so Sheets never runs it as a formula or reformats it. */
function cell_(v) {
  if (typeof v === 'number') return v;
  return v === undefined || v === null || v === '' ? '' : "'" + String(v);
}
function add_(name, o) { T_(name).rows.push(o); return o; }
function find_(name, fn) { return T_(name).rows.filter(fn)[0]; }
function flush_() {
  Object.keys(DB_).forEach(function (name) {
    var t = DB_[name];
    var line = function (o) { return t.head.map(function (c) { return cell_(o[c]); }); };
    var changed = t.rows.filter(function (o) { return o._row && o._was !== JSON.stringify(o); });
    var fresh = t.rows.filter(function (o) { return !o._row; });
    var w = t.head.length;
    // Write neighbouring changed rows together: far fewer Sheet calls on a big import.
    for (var i = 0; i < changed.length;) {
      var j = i;
      while (j + 1 < changed.length && changed[j + 1]._row === changed[j]._row + 1) j++;
      t.sheet.getRange(changed[i]._row, 1, j - i + 1, w).setValues(changed.slice(i, j + 1).map(line));
      i = j + 1;
    }
    if (fresh.length) {
      var at = t.sheet.getLastRow() + 1;
      var spare = t.sheet.getMaxRows() - (at + fresh.length - 1);
      if (spare < 0) t.sheet.insertRowsAfter(t.sheet.getMaxRows(), -spare + 50);
      t.sheet.getRange(at, 1, fresh.length, w).setValues(fresh.map(line));
    }
  });
  DB_ = {};
}

function settings_() {
  var s = {};
  DEFAULTS.forEach(function (d) { s[d[0]] = d[1]; });
  T_('Settings').rows.forEach(function (r) {
    if (!(r.key in s)) return;
    s[r.key] = typeof s[r.key] === 'number' ? (r.value === '' || isNaN(r.value) ? s[r.key] : Number(r.value)) : r.value;
  });
  return s;
}

/* ---------- Setup and page ---------- */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Kaizen portal').addItem('Set up or repair tabs', 'setup').addToUi();
}

/** Run once from the editor. Safe to run again: it only adds what is missing. */
function setup() {
  var me = Session.getEffectiveUser().getEmail();
  if (!me || Session.getActiveUser().getEmail() !== me) throw new Error('Only the owner can run setup.');
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var props = PropertiesService.getScriptProperties();
  props.setProperty('SHEET_ID', book.getId());
  if (!props.getProperty('SECRET')) props.setProperty('SECRET', uuid_() + uuid_());
  Object.keys(SCHEMA).forEach(function (name) {
    var sh = book.getSheetByName(name) || book.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, SCHEMA[name].length).setValues([SCHEMA[name]]).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
  });
  if (!props.getProperty('FOLDER_ID')) {
    props.setProperty('FOLDER_ID', DriveApp.createFolder('Kaizen ambassador proofs (private)').getId());
  }
  DB_ = {}; BOOK_ = null;
  DEFAULTS.forEach(function (d) {
    if (!find_('Settings', function (r) { return r.key === d[0]; })) add_('Settings', { key: d[0], value: d[1], about: d[2] });
  });
  if (!T_('Tasks').rows.length) DEFAULT_TASKS.forEach(function (t) {
    add_('Tasks', { id: t[0], title: t[1], type: t[2], brief: t[3], active: 'yes' });
  });
  var said = 'Tabs are ready.';
  if (!T_('Team').rows.length) {
    var pass = passcode_();
    add_('Team', { email: me.toLowerCase(), name: 'Portal owner', role: 'Lead', active: 'yes', hash: hash_(me.toLowerCase(), pass) });
    said += ' Your team login: ' + me + '  passcode: ' + pass + '  (shown once, keep it safe)';
  }
  flush_();
  Logger.log(said);
}

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle("Kaizen '27 Campus Ambassadors")
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ---------- Request handling ---------- */

/** who: any | amb | team | lead.  write: takes the lock, so two people never overwrite each other. */
var ROUTES = {
  home: { who: 'any', run: home_ },
  apply: { who: 'any', write: true, run: apply_ },
  login: { who: 'any', write: true, run: login_ },
  forgot: { who: 'any', write: true, run: forgot_ },
  me: { who: 'amb', run: me_ },
  submit: { who: 'amb', write: true, run: submit_ },
  claim: { who: 'amb', write: true, run: claim_ },
  team: { who: 'team', run: team_ },
  proof: { who: 'team', run: proof_ },
  review: { who: 'team', write: true, run: review_ },
  passGroups: { who: 'team', write: true, run: passGroups_ },
  reopen: { who: 'lead', write: true, run: reopen_ },
  decide: { who: 'lead', write: true, run: decide_ },
  status: { who: 'lead', write: true, run: status_ },
  resetPass: { who: 'lead', write: true, run: resetPass_ },
  adjust: { who: 'lead', write: true, run: adjust_ },
  importRegs: { who: 'lead', write: true, run: importRegs_ },
  resolve: { who: 'lead', write: true, run: resolve_ },
  decideClaim: { who: 'lead', write: true, run: decideClaim_ },
  findRegs: { who: 'team', run: findRegs_ },
  attend: { who: 'team', write: true, run: attend_ },
  saveTask: { who: 'lead', write: true, run: saveTask_ },
  saveKit: { who: 'lead', write: true, run: saveKit_ },
  notice: { who: 'lead', write: true, run: notice_ },
  saveSettings: { who: 'lead', write: true, run: saveSettings_ },
  saveMember: { who: 'lead', write: true, run: saveMember_ }
};

var MAIL_ = [];

function api(req) {
  var lock = null;
  DB_ = {}; BOOK_ = null; MAIL_ = [];
  try {
    var route = Object.prototype.hasOwnProperty.call(ROUTES, req && req.fn) ? ROUTES[req.fn] : null;
    if (!route) fail_('Unknown request.');
    if (route.write) {
      lock = LockService.getScriptLock();
      if (!lock.tryLock(20000)) fail_('The portal is busy. Try again in a few seconds.');
    }
    var user = route.who === 'any' ? null : user_(req.token, route.who);
    var data = route.run(req.args || {}, user) || {};
    if (route.write) { flush_(); SpreadsheetApp.flush(); }
    if (MAIL_.length) data.mail = sendMail_();
    return JSON.stringify({ ok: true, data: data });
  } catch (e) {
    if (!e.expected) console.error(e && e.stack || e);
    return JSON.stringify({ ok: false, error: e.expected ? e.message : 'Something went wrong on our side. Try again, and tell the team if it keeps happening.', login: !!e.login });
  } finally {
    if (lock) lock.releaseLock();
  }
}

function fail_(msg, login) { var e = new Error(msg); e.expected = true; e.login = login; throw e; }
function text_(v, max, label) {
  var s = String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').trim();
  if (label && !s) fail_(label + ' is needed.');
  if (s.length > max) fail_((label || 'That text') + ' is too long (limit ' + max + ' characters).');
  return s;
}
function email_(v) {
  var s = text_(v, 120, 'Email').toLowerCase();
  if (!/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/.test(s)) fail_("That email address doesn't look right.");
  return s;
}
function phone_(v) { return String(v || '').replace(/\D/g, '').slice(-10); }
function link_(v, needed) {
  var s = text_(v, 500, needed ? 'Link' : '');
  if (s && !/^https:\/\/[^\s"'<>\\]+$/i.test(s)) fail_('Links must start with https://');
  return s;
}
function date_(v) {
  var s = String(v || '');
  if (s && !/^\d{4}-\d{2}-\d{2}$/.test(s)) fail_('Dates must look like 2027-01-04.');
  return s;
}
function nextId_(name, prefix) {
  var top = T_(name).rows.reduce(function (m, r) {
    return r.id.indexOf(prefix) === 0 ? Math.max(m, parseInt(r.id.slice(prefix.length), 10) || 0) : m;
  }, 0);
  return prefix + (top + 1);
}
function need_(name, id) { return find_(name, function (r) { return r.id === id; }) || fail_('That item no longer exists. Refresh the page.'); }

/* ---------- Sign-in ---------- */

function uuid_() { return Utilities.getUuid().replace(/-/g, ''); }
function passcode_() {
  var abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', hex = uuid_() + uuid_(), out = '';
  // First hex digits of each UUID are random; skip the fixed version and variant digits.
  hex = hex.slice(0, 12) + hex.slice(17, 32) + hex.slice(32, 44);
  for (var i = 0; i < 8; i++) out += abc.charAt(parseInt(hex.substr(i * 4, 4), 16) % abc.length);
  return out;
}
function sign_(s) {
  var secret = PropertiesService.getScriptProperties().getProperty('SECRET');
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(s, secret));
}
function hash_(owner, pass) { return sign_('pass|' + owner + '|' + String(pass).toUpperCase().replace(/[^A-Z0-9]/g, '')); }
function token_(kind, id, hash) {
  var body = [kind, encodeURIComponent(id), nowMs_() + 7 * 864e5, hash.slice(0, 10)].join('|');
  return body + '|' + sign_('token|' + body);
}
function user_(token, who) {
  var p = String(token || '').split('|');
  var body = p.slice(0, 4).join('|');
  if (p.length !== 5 || sign_('token|' + body) !== p[4] || Number(p[2]) < nowMs_()) fail_('Please sign in again.', true);
  var id = decodeURIComponent(p[1]);
  var amb = p[0] === 'a';
  var u = amb ? find_('Ambassadors', function (r) { return r.id === id; })
    : find_('Team', function (r) { return r.email === id; });
  if (!u || !u.hash || u.hash.slice(0, 10) !== p[3] || !(amb ? onRoll_(u) : u.active === 'yes')) fail_('Please sign in again.', true);
  if (amb !== (who === 'amb') || (who === 'lead' && u.role !== 'Lead')) fail_("Your account can't do that.");
  return u;
}
function onRoll_(a) { return a.status === 'Active' || a.status === 'Warned'; }

function limit_(key, max, seconds, msg) {
  var c = CacheService.getScriptCache(), k = 'lim_' + sign_(key).slice(0, 40), n = Number(c.get(k)) || 0;
  if (n >= max) fail_(msg);
  c.put(k, String(n + 1), seconds);
}

function accounts_(login) {
  var mail = String(login || '').trim().toLowerCase(), code = compact_(login);
  var list = T_('Team').rows.filter(function (t) { return t.active === 'yes' && t.email === mail; })
    .map(function (t) { return { kind: 't', id: t.email, row: t }; });
  T_('Ambassadors').rows.forEach(function (a) {
    if (onRoll_(a) && (a.email === mail || (code && (compact_(a.code) === code || compact_(a.id) === code)))) list.push({ kind: 'a', id: a.id, row: a });
  });
  return list;
}
function login_(q) {
  var login = text_(q.login, 120, 'Your code or email'), pass = text_(q.pass, 40, 'Passcode');
  var list = accounts_(login);
  limit_('login|' + (list.length ? list[0].id : login.toLowerCase()), 8, 900, 'Too many tries. Wait 15 minutes, then try again.');
  for (var i = 0; i < list.length; i++) {
    var a = list[i], h = hash_(a.id, pass);
    var viaReset = a.row.resetHash && a.row.resetHash === h && a.row.resetAt > stamp_(nowMs_() - 864e5);
    if (viaReset) a.row.hash = h;
    if (a.row.hash && a.row.hash === h) {
      if (viaReset) a.row.resetHash = a.row.resetAt = '';
      return { token: token_(a.kind, a.id, h), kind: a.kind };
    }
  }
  fail_("That code and passcode don't match.");
}
/** The old passcode keeps working until the emailed one is used, so nobody can lock a person out. */
function forgot_(q) {
  var login = text_(q.login, 120, 'Your code or email');
  limit_('forgot|' + login.toLowerCase(), 3, 3600, 'We already sent one. Check your inbox and spam folder.');
  accounts_(login).forEach(function (a) {
    limit_('forgotId|' + a.id, 3, 3600, 'We already sent one. Check your inbox and spam folder.');
    var pass = passcode_();
    a.row.resetHash = hash_(a.id, pass); a.row.resetAt = stamp_();
    mail_(a.row.email, 'Your new Kaizen portal passcode', 'Hi ' + a.row.name + ',\n\nYour new passcode is ' + pass +
      '\nIt works for 24 hours, and becomes your passcode once you sign in with it.\n\n' + url_() + "\n\nDidn't ask for this? Ignore this email. Your old passcode still works.");
  });
  return {};
}
function url_() { return ScriptApp.getService().getUrl() || ''; }
function mail_(to, subject, body, pass) { MAIL_.push({ to: to, subject: subject, body: body, pass: pass }); }
/** If Google refuses a mail (daily limit), hand the passcode to the lead so it can be passed on. */
function sendMail_() {
  var failed = [];
  MAIL_.forEach(function (m) {
    try { MailApp.sendEmail({ to: m.to, subject: m.subject, body: m.body, name: 'Kaizen Campus Ambassadors' }); }
    catch (e) { console.error('mail', e && e.message); if (m.pass) failed.push({ to: m.to, pass: m.pass }); }
  });
  return { failed: failed };
}

/* ---------- Points: one log, everything else is a sum of it ---------- */

var NET_ = null;
/**
 * Makes the log agree with the truth: for this source and reference, `ambId` should hold `points`.
 * Writes only the difference, so imports can be repeated and every correction leaves a trail.
 */
function settle_(source, ref, ambId, points, by, note) {
  if (!DB_.Points_Log || NET_ === null || NET_.of !== DB_.Points_Log) {
    var log = T_('Points_Log');
    NET_ = { of: log, sums: {} };
    log.rows.forEach(function (p) {
      var k = p.source + '|' + p.ref, s = NET_.sums[k] = NET_.sums[k] || {};
      s[p.ambId] = (s[p.ambId] || 0) + p.points;
    });
  }
  var key = source + '|' + ref, held = NET_.sums[key] = NET_.sums[key] || {};
  if (ambId && !(ambId in held)) held[ambId] = 0;
  Object.keys(held).forEach(function (id) {
    var diff = (id === ambId ? points : 0) - held[id];
    if (!diff) return;
    held[id] += diff;
    add_('Points_Log', { at: stamp_(), ambId: id, source: source, ref: ref, points: diff, by: by, note: note || '' });
  });
}
function settleReg_(r, s, by) {
  var on = r.status === 'Credited' ? r.ambId : '';
  settle_('Registration', r.key, on, s.REG + s.TEAM_EXTRA * (Math.max(1, r.size) - 1), by);
  settle_('Attendance', r.key, on, r.attended === 'yes' ? s.ATTEND : 0, by);
}

/** Standings, optionally as they stood just before a moment (used for last week's ranks). */
function board_(before) {
  var pts = {}, regs = {}, att = {};
  T_('Points_Log').rows.forEach(function (p) { if (!before || p.at < before) pts[p.ambId] = (pts[p.ambId] || 0) + p.points; });
  T_('Registrations').rows.forEach(function (r) {
    if (r.status !== 'Credited' || (before && r.importedAt >= before)) return;
    regs[r.ambId] = (regs[r.ambId] || 0) + 1;
    if (r.attended === 'yes') att[r.ambId] = (att[r.ambId] || 0) + 1;
  });
  var list = T_('Ambassadors').rows.filter(onRoll_).map(function (a) {
    return { id: a.id, name: a.name, college: a.college, points: pts[a.id] || 0, regs: regs[a.id] || 0, attended: att[a.id] || 0 };
  });
  list.sort(function (a, b) { return b.points - a.points || b.attended - a.attended || b.regs - a.regs || (a.id < b.id ? -1 : 1); });
  list.forEach(function (a, i) { a.rank = i + 1; });
  return list;
}
function boardWithMoves_() {
  var cut = monday_(today_()) + ' 00:00:00', old = {}, any = false;
  board_(cut).forEach(function (a) { old[a.id] = a; if (a.points) any = true; });
  return board_().map(function (a) {
    a.move = any && old[a.id] ? old[a.id].rank - a.rank : 0;
    a.week = a.points - (old[a.id] ? old[a.id].points : 0);
    return a;
  });
}
/** What outsiders may see: no IDs, since an ID is half of a login. */
function openBoard_(list, mine) {
  return list.map(function (a) {
    return { rank: a.rank, name: a.name, college: a.college, points: a.points, regs: a.regs, move: a.move, me: !!mine && a.id === mine };
  });
}

/* ---------- Public ---------- */

function rules_(s) {
  var o = {};
  ['FEST_NAME', 'FEST_DATES', 'APPLY_OPEN', 'UNSTOP_URL', 'CONTACT', 'REG', 'TEAM_EXTRA', 'ATTEND', 'STORY', 'STORY_CAP', 'REPOST', 'REPOST_CAP',
    'REEL_MIN', 'REEL_MAX', 'REEL_CAP', 'GROUP', 'GROUP_CAP', 'PARTNER', 'WEEK_BONUS', 'CERT_MIN', 'TOP_N'].forEach(function (k) { o[k] = s[k]; });
  return o;
}
function home_() { return { rules: rules_(settings_()), board: openBoard_(boardWithMoves_()) }; }

function apply_(q) {
  var s = settings_();
  if (s.APPLY_OPEN !== 'yes') fail_('Applications are closed right now.');
  if (q.website) return {}; // hidden field: only bots fill it
  limit_('apply', 120, 3600, 'We are getting a lot of applications. Try again in an hour.');
  var a = {
    name: text_(q.name, 80, 'Name'), college: text_(q.college, 120, 'College'), year: text_(q.year, 30, 'Year'),
    phone: phone_(q.phone), email: email_(q.email),
    instagram: text_(q.instagram, 60, 'Instagram handle').replace(/^.*instagram\.com\//i, '').replace(/^@/, '').replace(/[\/?].*$/, '').toLowerCase(),
    followers: Math.max(0, Math.min(1e8, parseInt(q.followers, 10) || 0)), why: text_(q.why, 600, 'Your reason'),
    status: 'Applied', appliedAt: stamp_()
  };
  if (a.phone.length !== 10) fail_('Enter a 10-digit phone number.');
  if (!/^[a-z0-9._]{1,30}$/.test(a.instagram)) fail_("That Instagram handle doesn't look right.");
  if (find_('Ambassadors', function (r) { return r.email === a.email || r.phone === a.phone; })) fail_('We already have an application with that email or phone.');
  a.id = nextId_('Ambassadors', 'APP-');
  add_('Ambassadors', a);
  return {};
}

/* ---------- Ambassador ---------- */

function capOf_(type, s) {
  return { STORY: [s.STORY_CAP, 'day'], REPOST: [s.REPOST_CAP, 'week'], REEL: [s.REEL_CAP, 'week'], GROUP: [s.GROUP_CAP, 'week'] }[type] || null;
}
function usedOf_(ambId, type, period) {
  var t = today_(), wk = monday_(t);
  return T_('Submissions').rows.filter(function (x) {
    return x.ambId === ambId && x.type === type && x.status !== 'Rejected' && (period === 'day' ? x.day === t : monday_(x.day) === wk);
  }).length;
}
function openTask_(t) { var d = today_(); return t.active === 'yes' && (!t.opens || t.opens <= d) && (!t.due || t.due >= d); }

function me_(q, u) {
  var s = settings_(), board = boardWithMoves_(), mine = board.filter(function (a) { return a.id === u.id; })[0];
  var bySource = {};
  T_('Points_Log').rows.forEach(function (p) { if (p.ambId === u.id) bySource[p.source] = (bySource[p.source] || 0) + p.points; });
  var titles = {};
  T_('Tasks').rows.forEach(function (t) { titles[t.id] = t.title; });
  var comps = {};
  T_('Registrations').rows.forEach(function (r) { if (r.ambId === u.id && r.status === 'Credited') comps[r.competition] = (comps[r.competition] || 0) + 1; });
  var subs = T_('Submissions').rows.filter(function (x) { return x.ambId === u.id; });
  return {
    rules: rules_(s), whatsapp: s.WHATSAPP_URL,
    me: { id: u.id, code: u.code, name: u.name, college: u.college, status: u.status, rank: mine.rank, points: mine.points, regs: mine.regs, attended: mine.attended, move: mine.move, week: mine.week, of: board.length },
    tenth: board.length > s.TOP_N ? board[s.TOP_N - 1].points : 0,
    bySource: bySource, comps: comps, board: openBoard_(board, u.id),
    tasks: T_('Tasks').rows.filter(openTask_).map(function (t) {
      var cap = capOf_(t.type, s), used = cap ? usedOf_(u.id, t.type, cap[1]) : 0;
      var own = subs.filter(function (x) { return x.taskId === t.id && x.status !== 'Rejected'; });
      return { id: t.id, title: t.title, type: t.type, brief: t.brief, link: t.link, due: t.due, weekly: t.weekly, points: t.points,
        left: cap ? Math.max(0, cap[0] - used) : t.type === 'CUSTOM' ? 1 - Math.min(1, own.length) : null, per: cap ? cap[1] : '', done: own.length };
    }),
    subs: subs.slice(-60).reverse().map(function (x) {
      return { id: x.id, title: titles[x.taskId] || x.type, at: x.at, status: x.status, points: x.points, reason: x.reason };
    }),
    claims: T_('Claims').rows.filter(function (c) { return c.ambId === u.id; }).reverse().map(function (c) {
      return { email: c.email, competition: c.competition, status: c.status, reason: c.reason };
    }),
    kit: T_('Kit').rows.filter(function (k) { return k.active === 'yes'; }),
    notices: T_('Notices').rows.slice(-5).reverse().map(function (n) { return { at: n.at, text: n.text }; })
  };
}

/** instagram.com/p/ABC/?igsh=... and /reel/ABC are the same post. */
function sameLink_(url) {
  var m = /^https:\/\/(?:www\.)?instagram\.com\/(?:[^\/]+\/)?(?:p|reel|reels)\/([\w-]+)/i.exec(url);
  return m ? 'ig:' + m[1] : url.replace(/[?#].*$/, '').replace(/\/+$/, '').toLowerCase();
}

function submit_(q, u) {
  var s = settings_(), t = need_('Tasks', q.taskId);
  if (!openTask_(t)) fail_('This task is closed.');
  var live = T_('Submissions').rows.filter(function (x) { return x.status !== 'Rejected'; });
  var cap = capOf_(t.type, s);
  if (cap && usedOf_(u.id, t.type, cap[1]) >= cap[0]) fail_("You've reached the limit for this task " + (cap[1] === 'day' ? 'today.' : 'this week.'));
  if (t.type === 'CUSTOM' && live.some(function (x) { return x.ambId === u.id && x.taskId === t.id; })) fail_("You've already sent this one.");

  var needLink = t.type === 'REPOST' || t.type === 'REEL', needShot = t.type === 'STORY' || t.type === 'GROUP';
  var x = {
    id: nextId_('Submissions', 'S'), ambId: u.id, taskId: t.id, type: t.type, link: link_(q.link, needLink),
    note: text_(q.note, 600, t.type === 'PARTNER' ? 'Contact details' : t.type === 'GROUP' ? 'Group name and member count' : ''),
    at: stamp_(), day: today_(), status: 'Pending', flag: '', spot: ''
  };
  if (needLink && sameLink_(x.link).indexOf('ig:') !== 0) fail_('Paste the link to the Instagram post or reel itself.');
  if (needShot && !q.image) fail_('Add a screenshot.');
  if (t.type === 'CUSTOM' && !x.link && !q.image && !x.note) fail_('Add a link, a screenshot or a note.');

  if (x.link) live.forEach(function (o) {
    if (!o.link || sameLink_(o.link) !== sameLink_(x.link)) return;
    if (o.ambId === u.id) fail_("You've already sent that link.");
    x.flag = 'Same link as ' + o.id + ' from ' + o.ambId;
  });
  if (q.image) {
    var m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+\/=]+)$/.exec(q.image);
    if (!m) fail_('The screenshot must be a JPG, PNG or WebP image.');
    if (m[2].length > 8e6) fail_('That image is too large. Keep it under 6 MB.');
    var bytes = Utilities.base64Decode(m[2]);
    x.fileHash = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes));
    live.forEach(function (o) {
      if (o.fileHash !== x.fileHash) return;
      if (o.ambId === u.id) fail_("You've already sent that screenshot.");
      x.flag = 'Same screenshot as ' + o.id + ' from ' + o.ambId;
    });
    var folder = DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('FOLDER_ID'));
    x.fileId = folder.createFile(Utilities.newBlob(bytes, m[1], x.id + '-' + u.id + '.' + m[1].slice(6))).getId();
  }
  if (t.type === 'GROUP' && Math.random() * 100 < s.SPOT_PCT) x.spot = 'yes';
  add_('Submissions', x);
  return {};
}

function claim_(q, u) {
  var c = { email: email_(q.email), competition: text_(q.competition, 120, 'Competition') };
  var open = T_('Claims').rows.filter(function (r) { return r.ambId === u.id && r.status === 'Pending'; });
  if (open.some(function (r) { return r.email === c.email && r.competition === c.competition; })) fail_("You've already sent that claim.");
  if (open.length >= 15) fail_('You have 15 claims waiting. Let the team clear those first.');
  add_('Claims', { id: nextId_('Claims', 'C'), ambId: u.id, email: c.email, competition: c.competition, at: stamp_(), status: 'Pending' });
  return {};
}

/* ---------- Team: overview ---------- */

function collegeKey_(c) { return String(c || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }

function team_(q, u) {
  var s = settings_(), lead = u.role === 'Lead', ambs = {}, titles = {};
  T_('Ambassadors').rows.forEach(function (a) { ambs[a.id] = a; });
  T_('Tasks').rows.forEach(function (t) { titles[t.id] = t; });
  var out = {
    rules: rules_(s), user: { name: u.name, email: u.email, role: u.role }, today: today_(),
    queue: T_('Submissions').rows.filter(function (x) { return x.status === 'Pending' || x.status === 'Second review'; }).map(function (x) {
      var a = ambs[x.ambId] || {};
      return { id: x.id, amb: a.name, ambId: x.ambId, handle: a.instagram, title: (titles[x.taskId] || {}).title || x.type, type: x.type, link: x.link, hasFile: !!x.fileId,
        note: x.note, at: x.at, late: x.at < stamp_(nowMs_() - 1728e5), status: x.status, score1: x.score1, mine: x.by1 === u.email, flag: x.flag, spot: x.spot,
        worth: x.type === 'CUSTOM' ? (titles[x.taskId] || {}).points || 0 : s[x.type] };
    }),
    done: T_('Submissions').rows.filter(function (x) { return x.status === 'Approved' || x.status === 'Rejected'; }).slice(-30).reverse().map(function (x) {
      return { id: x.id, amb: (ambs[x.ambId] || {}).name, title: (titles[x.taskId] || {}).title || x.type, status: x.status, points: x.points, by: x.by2 || x.by1, at: x.reviewedAt, reason: x.reason };
    })
  };
  if (!lead) return out;

  var regs = T_('Registrations').rows, days = {}, credited = 0, attended = 0, gaps = {}, covered = {};
  var board = boardWithMoves_(), byId = {};
  board.forEach(function (b) { byId[b.id] = b; covered[collegeKey_(b.college)] = 1; });
  regs.forEach(function (r) {
    if (r.status === 'Void') return;
    var d = r.importedAt.slice(0, 10); days[d] = (days[d] || 0) + 1;
    if (r.status === 'Credited') credited++;
    if (r.attended === 'yes') attended++;
    var k = collegeKey_(r.college);
    if (k && !covered[k]) { gaps[k] = gaps[k] || { college: r.college, regs: 0 }; gaps[k].regs++; }
  });
  out.target = s.TARGET_REGS;
  out.counts = { regs: regs.filter(function (r) { return r.status !== 'Void'; }).length, credited: credited, attended: attended, today: days[out.today] || 0,
    active: board.length, colleges: Object.keys(covered).length };
  out.days = days;
  out.gaps = Object.keys(gaps).map(function (k) { return gaps[k]; }).sort(function (a, b) { return b.regs - a.regs; }).slice(0, 12);
  out.board = board;
  out.lastWeek = board_(monday_(out.today) + ' 00:00:00').slice(0, 3);
  out.ambs = T_('Ambassadors').rows.map(function (a) {
    var b = byId[a.id] || {};
    return { id: a.id, code: a.code, name: a.name, college: a.college, year: a.year, phone: a.phone, email: a.email, instagram: a.instagram, followers: a.followers, why: a.why,
      status: a.status, appliedAt: a.appliedAt, points: b.points || 0, regs: b.regs || 0, attended: b.attended || 0, rank: b.rank || '' };
  });
  out.flags = regs.filter(function (r) { return r.status === 'Flagged'; }).map(regView_);
  out.claims = T_('Claims').rows.filter(function (c) { return c.status === 'Pending'; }).map(function (c) {
    var hit = regs.filter(function (r) { return hasEmail_(r, c.email); });
    return { id: c.id, amb: (ambs[c.ambId] || {}).name, ambId: c.ambId, email: c.email, competition: c.competition, at: c.at, matches: hit.map(regView_) };
  });
  out.comps = regs.reduce(function (l, r) { if (l.indexOf(r.competition) < 0) l.push(r.competition); return l; }, []);
  out.tasks = T_('Tasks').rows; out.kit = T_('Kit').rows; out.notices = T_('Notices').rows.slice(-10).reverse();
  out.settings = DEFAULTS.map(function (d) { return { key: d[0], value: s[d[0]], about: d[2], number: typeof d[1] === 'number' }; });
  out.team = T_('Team').rows.map(function (t) { return { email: t.email, name: t.name, role: t.role, active: t.active }; });
  return out;
}
function regView_(r) {
  return { key: r.key, competition: r.competition, name: r.name, email: r.email, college: r.college, team: r.team, size: r.size, rawCode: r.rawCode, ambId: r.ambId,
    status: r.status, flag: r.flag, suggest: r.suggest, attended: r.attended };
}
function hasEmail_(r, email) { return r.email === email || (',' + r.memberEmails + ',').indexOf(',' + email + ',') >= 0; }

/* ---------- Team: reviewing proof ---------- */

function proof_(q) {
  var x = need_('Submissions', q.id);
  if (!x.fileId) fail_('No screenshot was sent.');
  var b = DriveApp.getFileById(x.fileId).getBlob();
  return { image: 'data:' + b.getContentType() + ';base64,' + Utilities.base64Encode(b.getBytes()) };
}

function review_(q, u) {
  var x = need_('Submissions', q.id), s = settings_();
  if (x.status !== 'Pending' && x.status !== 'Second review') fail_('Someone else has already reviewed this.');
  if (!q.approve) {
    x.reason = text_(q.reason, 300, 'A reason'); x.status = 'Rejected'; x.points = 0; x.reviewedAt = stamp_();
    if (x.by1 && x.by1 !== u.email) x.by2 = u.email; else x.by1 = u.email;
    return {};
  }
  if (x.type === 'REEL') {
    var n = Number(q.score);
    if (!(n >= s.REEL_MIN && n <= s.REEL_MAX)) fail_('Score the reel between ' + s.REEL_MIN + ' and ' + s.REEL_MAX + '.');
    if (x.status === 'Pending') { x.score1 = n; x.by1 = u.email; x.status = 'Second review'; return { second: true }; }
    if (x.by1 === u.email) fail_('A different reviewer has to give the second score.');
    x.score2 = n; x.by2 = u.email;
    approve_(x, Math.round((x.score1 + n) / 2), u);
  } else {
    x.by1 = u.email;
    approve_(x, x.type === 'CUSTOM' ? need_('Tasks', x.taskId).points || 0 : s[x.type], u);
  }
  return {};
}
function approve_(x, points, u) {
  x.status = 'Approved'; x.points = points; x.reason = ''; x.reviewedAt = stamp_();
  settle_('Task', x.id, x.ambId, points, u.email);
  weekBonus_(x, u);
}
/** Everyone who has every weekly task of that week approved gets the bonus; reopening one takes it back. */
function weekBonus_(x, u) {
  var t = find_('Tasks', function (r) { return r.id === x.taskId; });
  if (!t || t.weekly !== 'yes' || !t.due) return;
  var wk = monday_(t.due);
  var set = T_('Tasks').rows.filter(function (r) { return r.active === 'yes' && r.weekly === 'yes' && r.due && monday_(r.due) === wk; });
  var all = set.length > 0 && set.every(function (r) {
    return T_('Submissions').rows.some(function (o) { return o.ambId === x.ambId && o.taskId === r.id && o.status === 'Approved'; });
  });
  settle_('Weekly bonus', wk + '|' + x.ambId, x.ambId, all ? settings_().WEEK_BONUS : 0, u.email);
}
/** Group shares are worth little, so only the spot-check sample needs opening one by one. */
function passGroups_(q, u) {
  var s = settings_(), n = 0;
  T_('Submissions').rows.forEach(function (x) {
    if (x.type === 'GROUP' && x.status === 'Pending' && !x.spot && !x.flag) { x.by1 = u.email; approve_(x, s.GROUP, u); n++; }
  });
  return { count: n };
}
function reopen_(q, u) {
  var x = need_('Submissions', q.id);
  if (x.status !== 'Approved' && x.status !== 'Rejected') fail_('This is already open.');
  settle_('Task', x.id, x.ambId, 0, u.email, 'Reopened');
  x.status = 'Pending'; x.points = x.score1 = x.score2 = ''; x.by1 = x.by2 = x.reason = x.reviewedAt = '';
  weekBonus_(x, u);
  return {};
}

/* ---------- Team: ambassadors ---------- */

function decide_(q, u) {
  var a = need_('Ambassadors', q.id);
  if (a.status !== 'Applied' && a.status !== 'Rejected') fail_('This application is already decided.');
  a.decidedAt = stamp_(); a.decidedBy = u.email;
  if (!q.accept) { a.status = 'Rejected'; return {}; }
  var n = T_('Ambassadors').rows.reduce(function (m, r) { return r.id.indexOf('KZ27-') === 0 ? Math.max(m, Number(r.id.slice(5)) || 0) : m; }, 0) + 1;
  var first = (a.name.normalize('NFD').toUpperCase().match(/[A-Z]{2,}/) || ['CA'])[0].slice(0, 8);
  a.id = 'KZ27-' + ('00' + n).slice(-Math.max(3, String(n).length));
  a.code = 'KZ-' + first + (n < 10 ? '0' + n : n);
  a.status = 'Active';
  newPass_(a, "You're a Kaizen Campus Ambassador");
  return { id: a.id, code: a.code };
}
function newPass_(a, subject) {
  var pass = passcode_();
  a.hash = hash_(a.id, pass); a.resetHash = a.resetAt = '';
  mail_(a.email, subject, 'Hi ' + a.name + ',\n\nYour referral code: ' + a.code + '\nYour passcode: ' + pass + '\n\nSign in here: ' + url_() +
    '\n\nAsk everyone who registers on Unstop because of you to enter your referral code. Keep the passcode to yourself.\n\nTeam Kaizen, NSS IIT Delhi', pass);
}
function status_(q, u) {
  var a = need_('Ambassadors', q.id);
  if (['Active', 'Warned', 'Removed'].indexOf(q.status) < 0 || !a.code) fail_("That status can't be set.");
  a.status = q.status; a.decidedBy = u.email; a.decidedAt = stamp_();
  return {};
}
function resetPass_(q) {
  var a = need_('Ambassadors', q.id);
  if (!onRoll_(a)) fail_('This person is not an active ambassador.');
  newPass_(a, 'Your new Kaizen portal passcode');
  return {};
}
function adjust_(q, u) {
  var a = need_('Ambassadors', q.id), n = Math.round(Number(q.points));
  if (!a.code) fail_('This person is not an ambassador yet.');
  if (!n || Math.abs(n) > 1000) fail_('Enter points between -1000 and 1000.');
  add_('Points_Log', { at: stamp_(), ambId: a.id, source: 'Adjustment', ref: 'ADJ-' + uuid_().slice(0, 8), points: n, by: u.email, note: text_(q.note, 200, 'A reason') });
  return {};
}

/* ---------- Team: Unstop registrations ---------- */

function compact_(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function distance_(a, b) {
  var row = [], i, j;
  for (j = 0; j <= b.length; j++) row[j] = j;
  for (i = 1; i <= a.length; i++) {
    var diag = row[0]; row[0] = i;
    for (j = 1; j <= b.length; j++) { var up = row[j]; row[j] = Math.min(up + 1, row[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1)); diag = up; }
  }
  return row[b.length];
}
/** Decides who, if anyone, a registration belongs to. Guesses are only suggested, never credited. */
function judge_(r, ambs) {
  r.ambId = r.flag = r.suggest = '';
  var code = compact_(r.rawCode);
  if (!code || /^(NA|NO|NONE|NIL|NULL|0)$/.test(code)) { r.status = 'No code'; return; }
  r.status = 'Flagged';
  var a = ambs.filter(function (x) { return compact_(x.code) === code || compact_(x.id) === code; })[0];
  if (!a) {
    var near = ambs.map(function (x) { return [distance_(code, compact_(x.code)), x.id]; }).sort(function (x, y) { return x[0] - y[0]; });
    if (near.length && near[0][0] <= 2 && (near.length < 2 || near[1][0] > near[0][0])) r.suggest = near[0][1];
    r.flag = 'Code not recognised'; return;
  }
  r.suggest = a.id;
  if (!onRoll_(a)) { r.flag = 'Ambassador is not active'; return; }
  if (hasEmail_(r, a.email) || r.phone === a.phone || (',' + r.memberPhones + ',').indexOf(',' + a.phone + ',') >= 0) { r.flag = 'Ambassador used their own code'; return; }
  r.ambId = a.id; r.status = 'Credited'; r.suggest = '';
}

/** Takes the full export each time. Repeating an import changes nothing. */
function importRegs_(q, u) {
  var comp = text_(q.competition, 120, 'Competition name'), s = settings_(), list = q.rows;
  if (!Array.isArray(list) || !list.length) fail_('That file has no rows.');
  if (list.length > 10000) fail_('Import at most 10,000 rows at a time.');
  var clip = function (v, n) { return String(v === undefined || v === null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n); };
  var groups = {}, order = [], skipped = 0;
  list.forEach(function (raw) {
    var p = { name: clip(raw.name, 100), email: clip(raw.email, 120).toLowerCase(), phone: phone_(raw.phone), college: clip(raw.college, 150), team: clip(raw.team, 100),
      size: Math.min(20, parseInt(raw.size, 10) || 0), lead: /lead|captain/i.test(raw.role || ''), code: clip(raw.code, 60) };
    if (p.email.indexOf('@') < 1) { skipped++; return; }
    var k = p.team ? 't:' + p.team.toLowerCase() : 'e:' + p.email;
    if (!groups[k]) { groups[k] = []; order.push(k); }
    groups[k].push(p);
  });
  var ambs = T_('Ambassadors').rows.filter(function (a) { return a.code; });
  var have = {}, seen = {}, res = { added: 0, updated: 0, duplicates: 0, skipped: skipped, credited: 0, flagged: 0, noCode: 0, missing: 0 };
  T_('Registrations').rows.forEach(function (r) { have[r.key] = r; });
  order.forEach(function (k) {
    var g = groups[k], people = {}, lead = g.filter(function (p) { return p.lead; })[0] || g[0];
    g.forEach(function (p) { people[p.email] = p; });
    var emails = Object.keys(people), key = comp.toLowerCase() + '|' + lead.email;
    res.duplicates += g.length - emails.length;
    if (seen[key]) { res.duplicates++; return; }
    seen[key] = 1;
    var r = have[key], old = r && JSON.stringify(r);
    if (!r) r = add_('Registrations', { key: key, competition: comp, importedAt: stamp_(), locked: '', attended: '', decidedBy: '' });
    r.name = lead.name; r.email = lead.email; r.phone = lead.phone; r.college = lead.college; r.team = lead.team;
    r.size = lead.team ? Math.max(emails.length, lead.size) : 1;
    r.memberEmails = emails.join(','); r.memberPhones = emails.map(function (e) { return people[e].phone; }).filter(String).join(',');
    r.rawCode = lead.code || (g.filter(function (p) { return p.code; })[0] || {}).code || '';
    if (r.locked !== 'yes') judge_(r, ambs); // a person's decision always wins over the script
    settleReg_(r, s, u.email);
    if (!old) res.added++; else if (old !== JSON.stringify(r)) res.updated++;
    res[r.status === 'Credited' ? 'credited' : r.status === 'Flagged' ? 'flagged' : 'noCode']++;
  });
  res.missing = T_('Registrations').rows.filter(function (r) { return r.competition.toLowerCase() === comp.toLowerCase() && !seen[r.key]; }).length;
  return res;
}
function needReg_(key) { return find_('Registrations', function (r) { return r.key === key; }) || fail_('That registration no longer exists. Refresh the page.'); }

/** action: credit (to ambId) | nocode (real registration, nobody credited) | void (fake or cancelled) */
function resolve_(q, u) {
  var r = needReg_(q.key);
  if (q.action === 'credit') {
    var a = need_('Ambassadors', q.ambId);
    if (!onRoll_(a)) fail_('That ambassador is not active.');
    r.ambId = a.id; r.status = 'Credited';
  } else if (q.action === 'nocode' || q.action === 'void') {
    r.ambId = ''; r.status = q.action === 'void' ? 'Void' : 'No code';
  } else fail_('Unknown action.');
  r.locked = 'yes'; r.decidedBy = u.email; r.flag = r.suggest = '';
  settleReg_(r, settings_(), u.email);
  return {};
}
function decideClaim_(q, u) {
  var c = need_('Claims', q.id);
  if (c.status !== 'Pending') fail_('This claim is already decided.');
  c.by = u.email;
  if (!q.accept) { c.reason = text_(q.reason, 200, 'A reason'); c.status = 'Rejected'; return {}; }
  var r = needReg_(q.key), a = need_('Ambassadors', c.ambId);
  if (!hasEmail_(r, c.email)) fail_('That registration has a different email.');
  if (r.status !== 'No code' || compact_(r.rawCode)) fail_('That registration already has a code, so it can\'t be claimed.');
  if (hasEmail_(r, a.email)) fail_("Ambassadors can't claim their own registration.");
  c.status = 'Accepted';
  return resolve_({ key: r.key, action: 'credit', ambId: a.id }, u);
}
function findRegs_(q) {
  var t = text_(q.text, 100, 'A name, email or team').toLowerCase();
  if (t.length < 3) fail_('Type at least 3 letters.');
  return { regs: T_('Registrations').rows.filter(function (r) {
    return r.status !== 'Void' && [r.name, r.memberEmails, r.team].join(' ').toLowerCase().indexOf(t) >= 0;
  }).slice(0, 30).map(regView_) };
}
function attend_(q, u) {
  var r = needReg_(q.key);
  r.attended = q.on ? 'yes' : '';
  settleReg_(r, settings_(), u.email);
  return {};
}

/* ---------- Team: content and settings ---------- */

function saveTask_(q) {
  var types = ['STORY', 'REPOST', 'REEL', 'GROUP', 'PARTNER', 'CUSTOM'];
  if (types.indexOf(q.type) < 0) fail_('Pick a task type.');
  var t = q.id ? need_('Tasks', q.id) : null;
  var v = { title: text_(q.title, 100, 'Title'), type: q.type, brief: text_(q.brief, 600), link: link_(q.link), opens: date_(q.opens), due: date_(q.due),
    weekly: q.weekly ? 'yes' : '', points: q.type === 'CUSTOM' ? Math.max(0, Math.min(200, Math.round(Number(q.points)) || 0)) : '', active: q.active === false ? '' : 'yes' };
  if (v.weekly && !v.due) fail_('A weekly task needs a due date.');
  if (v.opens && v.due && v.opens > v.due) fail_('The task opens after it is due.');
  if (v.type === 'CUSTOM' && !v.points) fail_('Set the points for this task.');
  if (t && t.type !== v.type && T_('Submissions').rows.some(function (x) { return x.taskId === t.id; })) fail_("People have already submitted this task, so its type can't change. Make a new one.");
  if (!t) t = add_('Tasks', { id: nextId_('Tasks', 'T') });
  Object.keys(v).forEach(function (k) { t[k] = v[k]; });
  return {};
}
function saveKit_(q) {
  var v = { title: text_(q.title, 100, 'Title'), kind: text_(q.kind, 30, 'Kind'), url: link_(q.url), caption: text_(q.caption, 2200), active: q.active === false ? '' : 'yes' };
  if (!v.url && !v.caption) fail_('Add a link or a caption.');
  var k = q.id ? need_('Kit', q.id) : add_('Kit', { id: nextId_('Kit', 'K') });
  Object.keys(v).forEach(function (c) { k[c] = v[c]; });
  return {};
}
function notice_(q, u) { add_('Notices', { id: nextId_('Notices', 'N'), at: stamp_(), text: text_(q.text, 500, 'Message'), by: u.email }); return {}; }
function saveSettings_(q) {
  DEFAULTS.forEach(function (d) {
    if (!q.values || !(d[0] in q.values)) return;
    var v = q.values[d[0]], num = typeof d[1] === 'number';
    if (num) { if (String(v).trim() === '' || !(Number(v) >= 0 && Number(v) <= 1e6)) fail_('"' + d[2] + '" must be a number, 0 or more.'); v = Number(v); }
    else v = /_URL$/.test(d[0]) ? link_(v) : text_(v, 300);
    var r = find_('Settings', function (x) { return x.key === d[0]; }) || add_('Settings', { key: d[0], about: d[2] });
    r.value = String(v);
  });
  var s = settings_();
  if (s.REEL_MIN > s.REEL_MAX) fail_('The lowest reel score is above the highest.');
  return {};
}
function saveMember_(q, u) {
  var mail = email_(q.email), m = find_('Team', function (t) { return t.email === mail; });
  var role = q.role === 'Lead' ? 'Lead' : 'Reviewer', active = q.active === false ? '' : 'yes';
  if (mail === u.email && (role !== 'Lead' || !active)) fail_("You can't remove your own lead access.");
  if (!m) m = add_('Team', { email: mail });
  m.name = text_(q.name, 80, 'Name'); m.role = role; m.active = active;
  if (active && (!m.hash || q.newPass)) {
    var pass = passcode_();
    m.hash = hash_(mail, pass);
    mail_(mail, 'Your Kaizen portal team login', 'Hi ' + m.name + ',\n\nYou can now sign in to the ambassador portal as a ' + role.toLowerCase() + '.\n\nEmail: ' + mail + '\nPasscode: ' + pass + '\n\n' + url_(), pass);
  }
  return {};
}
