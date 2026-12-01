/**
 * Converts unpacked LIFEBLOCK_Hour_Reconciled_Curriculum.xlsx XML into
 * src/features/learning/data/curriculum-v1.json.
 * Run only at build/ingestion time, never in the browser.
 */
const fs = require('fs');
const path = require('path');

const base =
  process.env.XLSX_UNPACKED_DIR ||
  'C:/Users/MaheshM/.gemini/antigravity/brain/100401a7-e713-4849-81c0-4b0a106eedc2/scratch/xlsx_inspect/unpacked/xl';

function decodeXml(s) {
  return String(s || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#8211;/g, '–')
    .replace(/&#8212;/g, '—');
}

const sharedStrings = [];
const ssPath = path.join(base, 'sharedStrings.xml');
if (fs.existsSync(ssPath)) {
  const ssXml = fs.readFileSync(ssPath, 'utf8');
  for (const m of ssXml.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
    const texts = [];
    for (const t of m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)) {
      texts.push(decodeXml(t[1]));
    }
    sharedStrings.push(texts.join(''));
  }
}

const relsXml = fs.readFileSync(path.join(base, '_rels/workbook.xml.rels'), 'utf8');
const relMap = {};
for (const m of relsXml.matchAll(/<Relationship\b([^>]+)\/>/g)) {
  const idM = m[1].match(/Id="([^"]+)"/);
  const tgtM = m[1].match(/Target="([^"]+)"/);
  if (idM && tgtM) relMap[idM[1]] = tgtM[1].replace(/^\/xl\//, '');
}

const wbXml = fs.readFileSync(path.join(base, 'workbook.xml'), 'utf8');
const sheets = {};
for (const m of wbXml.matchAll(/<sheet\b([^>]+)\/>/g)) {
  const nameM = m[1].match(/name="([^"]+)"/);
  const rIdM = m[1].match(/r:id="([^"]+)"/);
  if (nameM && rIdM) sheets[decodeXml(nameM[1])] = relMap[rIdM[1]];
}

function colToIdx(col) {
  let idx = 0;
  for (let i = 0; i < col.length; i++) idx = idx * 26 + (col.charCodeAt(i) - 64);
  return idx - 1;
}

function parseSheet(name) {
  const xml = fs.readFileSync(path.join(base, sheets[name]), 'utf8');
  const rows = [];
  for (const rm of xml.matchAll(/<row\b[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
    const arr = [];
    for (const cm of rm[2].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
      const attrs = cm[1];
      const body = cm[2];
      const refM = attrs.match(/r="([A-Z]+)\d+"/);
      const tM = attrs.match(/t="([^"]+)"/);
      const idx = refM ? colToIdx(refM[1]) : arr.length;
      const type = tM ? tM[1] : 'n';
      let val = '';
      if (type === 'inlineStr') {
        const isM = body.match(/<t[^>]*>([\s\S]*?)<\/t>/);
        val = isM ? decodeXml(isM[1]) : '';
      } else {
        const vM = body.match(/<v>([\s\S]*?)<\/v>/);
        if (vM) val = type === 's' ? (sharedStrings[Number(vM[1])] ?? '') : decodeXml(vM[1]);
      }
      arr[idx] = val;
    }
    rows.push(arr);
  }
  return rows;
}

const coursesRows = parseSheet('Educative Courses');
const roadmapRows = parseSheet('26 Week Roadmap');
const aiPracRows = parseSheet('AI Practical Work 160h');
const sdPracRows = parseSheet('SD Practical Work 203h');
const dailyPlanRows = parseSheet('Daily Hour Plan');
const dailySchedRows = parseSheet('Daily Schedule');
const stretchRows = parseSheet('Optional Stretch 156h');

const courses = [];
const courseUrlMap = new Map();
for (let i = 1; i < coursesRows.length; i++) {
  const r = coursesRows[i];
  if (!r || !r[2]) continue;
  const trackCode = r[0] === 'AI' ? 'APPLIED_AI' : 'SYSTEM_DESIGN';
  const name = r[2].trim();
  const url = (r[7] || '').trim() || null;
  courses.push({
    trackCode,
    sequence: Number(r[1] || i),
    name,
    publishedDuration: (r[3] || '').trim(),
    url,
  });
  courseUrlMap.set(name.toLowerCase(), url);
}

function findCourseUrl(courseNamesStr) {
  if (!courseNamesStr) return null;
  const first = courseNamesStr.split(';')[0].trim().toLowerCase();
  for (const [k, url] of courseUrlMap.entries()) {
    if (k === first || k.includes(first) || first.includes(k)) return url;
  }
  return null;
}

const roadmapByWeek = new Map();
for (let i = 1; i < roadmapRows.length; i++) {
  const r = roadmapRows[i];
  if (!r || !r[0] || isNaN(Number(r[0]))) continue;
  roadmapByWeek.set(Number(r[0]), {
    weekNumber: Number(r[0]),
    aiCourse: (r[2] || '').trim(),
    aiSection: (r[3] || '').trim(),
    sdCourse: (r[4] || '').trim(),
    sdSection: (r[5] || '').trim(),
    aiFocus: (r[8] || '').trim(),
    sdFocus: (r[9] || '').trim(),
    deliverable: (r[12] || '').trim(),
  });
}

const aiPracByWeek = new Map();
for (let i = 1; i < aiPracRows.length; i++) {
  const r = aiPracRows[i];
  if (!r || !r[0] || isNaN(Number(r[0]))) continue;
  aiPracByWeek.set(Number(r[0]), {
    focus: (r[1] || '').trim(),
    breakdown: (r[3] || '').trim(),
    evidence: (r[4] || '').trim(),
  });
}

const sdPracByWeek = new Map();
for (let i = 1; i < sdPracRows.length; i++) {
  const r = sdPracRows[i];
  if (!r || !r[0] || isNaN(Number(r[0]))) continue;
  sdPracByWeek.set(Number(r[0]), {
    focus: (r[1] || '').trim(),
    breakdown: (r[3] || '').trim(),
    evidence: (r[4] || '').trim(),
  });
}

const dailySchedByDate = new Map();
for (let i = 1; i < dailySchedRows.length; i++) {
  const r = dailySchedRows[i];
  if (!r || !r[0] || !/^\d{4}-\d{2}-\d{2}$/.test(r[0])) continue;
  dailySchedByDate.set(r[0], {
    aiCourse: (r[13] || '').trim(),
    aiSection: (r[14] || '').trim(),
    sdCourse: (r[15] || '').trim(),
    sdSection: (r[16] || '').trim(),
  });
}

const stretchByWeek = new Map();
for (let i = 1; i < stretchRows.length; i++) {
  const r = stretchRows[i];
  if (!r || !r[0] || isNaN(Number(r[0]))) continue;
  stretchByWeek.set(Number(r[0]), {
    hours: Number(r[1] || 6),
    suggestion: (r[2] || '').trim(),
    note: (r[3] || '').trim(),
  });
}

const PROGRAM_ID = 'prog-lifeblock-2026-v1';
const TRACK_AI_ID = 'track-applied-ai';
const TRACK_SD_ID = 'track-system-design';

const tracks = [
  {
    id: TRACK_AI_ID,
    programId: PROGRAM_ID,
    code: 'APPLIED_AI',
    name: 'Applied AI Engineering',
    targetHours: 260,
    courseHours: 100,
    practicalHours: 160,
    displayOrder: 1,
  },
  {
    id: TRACK_SD_ID,
    programId: PROGRAM_ID,
    code: 'SYSTEM_DESIGN',
    name: 'System Design',
    targetHours: 260,
    courseHours: 57,
    practicalHours: 203,
    displayOrder: 2,
  },
];

// Group dates per week from Daily Hour Plan
const weekDatesMap = new Map();
const activities = [];
let displayOrder = 1;

function inferPracticalType(trackCode, title) {
  const t = title.toLowerCase();
  if (t.includes('mock')) return 'MOCK_INTERVIEW';
  if (t.includes('revision') || t.includes('review')) return 'REVISION';
  if (t.includes('experiment') || t.includes('benchmark') || t.includes('eval')) return 'EXPERIMENT';
  if (t.includes('capstone') || t.includes('project')) return 'PROJECT';
  if (t.includes('adr') || t.includes('document')) return 'DOCUMENTATION';
  return trackCode === 'APPLIED_AI' ? 'CODING' : 'SYSTEM_DESIGN';
}

for (let i = 1; i < dailyPlanRows.length; i++) {
  const r = dailyPlanRows[i];
  if (!r || !r[0] || !/^\d{4}-\d{2}-\d{2}$/.test(r[0])) continue;

  const date = r[0];
  const weekNumber = Number(r[2]);
  const aiCourseH = Number(r[3] || 0);
  const aiPracH = Number(r[4] || 0);
  const aiTask = (r[6] || '').trim();
  const sdCourseH = Number(r[7] || 0);
  const sdPracH = Number(r[8] || 0);
  const sdTask = (r[10] || '').trim();
  const evidence = (r[12] || '').trim() || 'Save lesson progress or commit implementation artifact.';

  if (!weekDatesMap.has(weekNumber)) weekDatesMap.set(weekNumber, []);
  weekDatesMap.get(weekNumber).push(date);

  const rm = roadmapByWeek.get(weekNumber) || {};
  const ds = dailySchedByDate.get(date) || {};
  const aiPrac = aiPracByWeek.get(weekNumber) || {};
  const sdPrac = sdPracByWeek.get(weekNumber) || {};

  const aiCourseName = ds.aiCourse || rm.aiCourse || null;
  const aiSectionName = ds.aiSection || rm.aiSection || null;
  const sdCourseName = ds.sdCourse || rm.sdCourse || null;
  const sdSectionName = ds.sdSection || rm.sdSection || null;

  if (aiCourseH > 0) {
    activities.push({
      id: `act-${date}-ai-course`,
      moduleId: `mod-ai-w${weekNumber}`,
      trackId: TRACK_AI_ID,
      trackCode: 'APPLIED_AI',
      weekNumber,
      activityDate: date,
      title: `W${weekNumber} AI Course: ${aiCourseName || rm.aiFocus || 'Educative Study'}`,
      activityType: 'COURSE',
      courseName: aiCourseName,
      subsectionName: aiSectionName,
      courseUrl: findCourseUrl(aiCourseName),
      instructions: aiTask || `Complete assigned Educative subsection(s): ${aiSectionName || ''}`,
      expectedEvidence: 'Mark Educative subsection progress and record key takeaways.',
      plannedMinutes: Math.round(aiCourseH * 60),
      isMandatory: true,
      displayOrder: displayOrder++,
      curriculumVersion: 'v1',
    });
  }

  if (aiPracH > 0) {
    const pTitle = aiPrac.focus || rm.aiFocus || 'Applied AI Implementation';
    activities.push({
      id: `act-${date}-ai-prac`,
      moduleId: `mod-ai-w${weekNumber}`,
      trackId: TRACK_AI_ID,
      trackCode: 'APPLIED_AI',
      weekNumber,
      activityDate: date,
      title: `W${weekNumber} AI Practice: ${pTitle.slice(0, 72)}${pTitle.length > 72 ? '…' : ''}`,
      activityType: inferPracticalType('APPLIED_AI', pTitle),
      courseName: aiCourseName,
      subsectionName: null,
      courseUrl: null,
      instructions: aiPrac.breakdown || aiTask || pTitle,
      expectedEvidence: aiPrac.evidence || evidence,
      plannedMinutes: Math.round(aiPracH * 60),
      isMandatory: true,
      displayOrder: displayOrder++,
      curriculumVersion: 'v1',
    });
  }

  if (sdCourseH > 0) {
    activities.push({
      id: `act-${date}-sd-course`,
      moduleId: `mod-sd-w${weekNumber}`,
      trackId: TRACK_SD_ID,
      trackCode: 'SYSTEM_DESIGN',
      weekNumber,
      activityDate: date,
      title: `W${weekNumber} SD Course: ${sdCourseName || rm.sdFocus || 'Educative Study'}`,
      activityType: 'COURSE',
      courseName: sdCourseName,
      subsectionName: sdSectionName,
      courseUrl: findCourseUrl(sdCourseName),
      instructions: sdTask || `Complete assigned Educative subsection(s): ${sdSectionName || ''}`,
      expectedEvidence: 'Mark Educative subsection progress and summarize architecture concepts.',
      plannedMinutes: Math.round(sdCourseH * 60),
      isMandatory: true,
      displayOrder: displayOrder++,
      curriculumVersion: 'v1',
    });
  }

  if (sdPracH > 0) {
    const pTitle = sdPrac.focus || rm.sdFocus || 'System Design Exercise';
    activities.push({
      id: `act-${date}-sd-prac`,
      moduleId: `mod-sd-w${weekNumber}`,
      trackId: TRACK_SD_ID,
      trackCode: 'SYSTEM_DESIGN',
      weekNumber,
      activityDate: date,
      title: `W${weekNumber} SD Practice: ${pTitle.slice(0, 72)}${pTitle.length > 72 ? '…' : ''}`,
      activityType: inferPracticalType('SYSTEM_DESIGN', pTitle),
      courseName: sdCourseName,
      subsectionName: null,
      courseUrl: null,
      instructions: sdPrac.breakdown || sdTask || pTitle,
      expectedEvidence: sdPrac.evidence || evidence,
      plannedMinutes: Math.round(sdPracH * 60),
      isMandatory: true,
      displayOrder: displayOrder++,
      curriculumVersion: 'v1',
    });
  }
}

const modules = [];
for (let w = 1; w <= 26; w++) {
  const dates = (weekDatesMap.get(w) || []).sort();
  const startDate = dates[0] || '2026-12-01';
  const endDate = dates[dates.length - 1] || '2027-05-31';
  const rm = roadmapByWeek.get(w) || {};

  modules.push({
    id: `mod-ai-w${w}`,
    trackId: TRACK_AI_ID,
    trackCode: 'APPLIED_AI',
    weekNumber: w,
    title: `Week ${w}: ${rm.aiFocus || 'Applied AI'}`,
    description: `${rm.aiCourse || ''} — ${rm.aiSection || ''}`.trim(),
    startDate,
    endDate,
    plannedHours: 10,
    displayOrder: w * 2 - 1,
  });

  modules.push({
    id: `mod-sd-w${w}`,
    trackId: TRACK_SD_ID,
    trackCode: 'SYSTEM_DESIGN',
    weekNumber: w,
    title: `Week ${w}: ${rm.sdFocus || 'System Design'}`,
    description: `${rm.sdCourse || ''} — ${rm.sdSection || ''}`.trim(),
    startDate,
    endDate,
    plannedHours: 10,
    displayOrder: w * 2,
  });
}

// Add weekly optional stretch activities (explicitly isMandatory: false, excluded from 520h)
for (let w = 1; w <= 26; w++) {
  const dates = (weekDatesMap.get(w) || []).sort();
  const sundayDate = dates[dates.length - 1] || '2026-12-06';
  const st = stretchByWeek.get(w);
  if (st) {
    activities.push({
      id: `act-w${w}-optional-stretch`,
      moduleId: `mod-ai-w${w}`,
      trackId: TRACK_AI_ID,
      trackCode: 'APPLIED_AI',
      weekNumber: w,
      activityDate: sundayDate,
      title: `W${w} Optional Stretch (Max ${st.hours}h)`,
      activityType: 'PROJECT',
      courseName: null,
      subsectionName: null,
      courseUrl: null,
      instructions: st.suggestion,
      expectedEvidence: st.note,
      plannedMinutes: st.hours * 60,
      isMandatory: false,
      displayOrder: displayOrder++,
      curriculumVersion: 'v1',
    });
  }
}

const seed = {
  version: 'v1',
  programName: 'Applied AI Engineer + System Design Programme',
  startDate: '2026-12-01',
  endDate: '2027-05-31',
  totalWeeks: 26,
  totalDays: 182,
  totalCoreHours: 520,
  weeklyCoreHours: 20,
  courses,
  tracks,
  modules,
  activities,
};

const outPath = path.resolve(__dirname, '../src/features/learning/data/curriculum-v1.json');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(seed, null, 2));
console.log(`Generated ${outPath}: ${modules.length} modules, ${activities.length} activities.`);
