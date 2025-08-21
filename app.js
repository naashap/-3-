
// Load normative data and wire UI
const state = {
  data: null
};

async function loadData() {
  const res = await fetch('data.json', {cache: 'no-store'});
  if (!res.ok) throw new Error('שגיאה בטעינת הנתונים');
  state.data = await res.json();
}

function monthsFromAgeInput(str) {
  if (!str) return NaN;
  str = String(str).trim();

  // אפשרות להזין רק חודשים (מספר שלם)
  if (/^\d+$/.test(str)) {
    return parseInt(str, 10);
  }

  // אפשרות להזין שנים:חודשים (עם נקודתיים)
  if (str.includes(':')) {
    const parts = str.split(':').map(s => s.trim());
    if (parts.length === 2) {
      const years = parseInt(parts[0], 10);
      const months = parseInt(parts[1], 10);
      if (Number.isFinite(years) && Number.isFinite(months) && months >= 0 && months < 12) {
        return years * 12 + months;
      }
    }
  }

  // אפשרות להזין שנים.חודשים (עם נקודה)
  if (str.includes('.')) {
    const parts = str.split('.').map(s => s.trim());
    if (parts.length === 2) {
      const years = parseInt(parts[0], 10);
      const months = parseInt(parts[1], 10);
      if (Number.isFinite(years) && Number.isFinite(months) && months >= 0 && months < 12) {
        return years * 12 + months;
      }
    }
  }

  return NaN;
}

function parseNumber(str) {
  if (typeof str !== 'string') return Number(str);
  const norm = str.replace(',', '.');
  return Number(norm);
}

function populateTests() {
  const testSelect = document.getElementById('testSelect');
  testSelect.innerHTML = `<option value="">— בחרי מבחן —</option>`;
  for (const t of state.data.tests) {
    const opt = document.createElement('option');
    opt.value = t.test_id;
    opt.textContent = t.test_name_he;
    testSelect.appendChild(opt);
  }
}

function populateSubtests(testId) {
  const subSel = document.getElementById('subtestSelect');
  subSel.innerHTML = `<option value="">— בחרי תת־מבחן —</option>`;
  subSel.disabled = true;

  const t = state.data.tests.find(x => x.test_id === testId);
  if (!t) return;

  const map = new Map();
  for (const ag of t.age_groups) {
    for (const st of ag.subtests) {
      if (!map.has(st.subtest_id)) {
        map.set(st.subtest_id, st.subtest_name_he);
      }
    }
  }
  for (const [id, name] of map.entries()) {
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = name;
    subSel.appendChild(opt);
  }
  subSel.disabled = false;
}

function findNorms(testId, subtestId, childMonths) {
  const test = state.data.tests.find(t => t.test_id === testId);
  if (!test) return null;
  const band = test.age_groups.find(ag => childMonths >= ag.age_min_months && childMonths <= ag.age_max_months);
  if (!band) return { error: `לא נמצאה קבוצת גיל מתאימה בטווחי המבחן (${childMonths} חודשים).` };
  const st = band.subtests.find(s => s.subtest_id === subtestId);
  if (!st) return { error: `תת־המבחן לא קיים עבור קבוצת הגיל שנבחרה.` };
  if (!Number.isFinite(st.sd) || st.sd === 0) return { error: `סטיית תקן חסרה או אפסית.` };
  return { mean: st.mean, sd: st.sd, band };
}

// Updated interpretation rules
function interpretZ(z) {
  if (!Number.isFinite(z)) return null;
  if (z >= -1.25 && z <= 1.25) {
    return { label: 'בתחום הנורמה לגיל', cls: 'ok', recommend: false };
  }
  if (z > 1.25) {
    return { label: 'מעל תחום הנורמה לגיל', cls: 'ok', recommend: false };
  }
  if (z > -1.5 && z < -1.25) {
    return { label: 'מעט מתחת לתחום הנורמה לגיל', cls: 'warn', recommend: false };
  }
  if (z >= -3 && z <= -1.5) {
    return { label: 'נמוך מתחום הנורמה לגיל', cls: 'attn', recommend: true };
  }
  if (z < -3) {
    return { label: 'נמוך משמעותית מהממוצע לגיל', cls: 'attn', recommend: true };
  }
  return null;
}

function renderResult(z, mean, sd, usedBand) {
  const box = document.getElementById('result');
  const content = document.getElementById('resultContent');
  const info = interpretZ(z);
  const zTxt = Number.isFinite(z) ? z.toFixed(2) : '—';
  const meanTxt = Number.isFinite(mean) ? mean.toFixed(3) : '—';
  const sdTxt = Number.isFinite(sd) ? sd.toFixed(3) : '—';

  const bandTxt = usedBand ? `קבוצת גיל: ${usedBand.age_min_months}–${usedBand.age_max_months} חוד׳` : '';

  const recommendation = info?.recommend
    ? `<div style="margin-top:8px"><span class="badge attn">סף טיפול במקום העבודה: z &lt; -1.5 → מומלץ לשקול טיפול</span></div>`
    : '';

  content.innerHTML = `
    <div class="z">ציון תקן (Z): <b>${zTxt}</b>
      ${info && info.label ? `<span class="badge ${info.cls}">${info.label}</span>` : ''}
    </div>
    <div>ממוצע: <code>${meanTxt}</code> · סטיית תקן: <code>${sdTxt}</code></div>
    <div style="margin-top:6px;color:#a8b3d6">${bandTxt}</div>
    ${recommendation}
  `;
  box.hidden = false;
}

function clearResult() {
  document.getElementById('result').hidden = true;
  document.getElementById('resultContent').innerHTML = '';
}

async function init() {
  await loadData();
  populateTests();

  const testSel = document.getElementById('testSelect');
  const subSel = document.getElementById('subtestSelect');
  const form = document.getElementById('calc-form');
  const resetBtn = document.getElementById('resetBtn');

  testSel.addEventListener('change', (e) => {
    populateSubtests(e.target.value);
    clearResult();
  });

  subSel.addEventListener('change', clearResult);

  resetBtn.addEventListener('click', () => {
    form.reset();
    populateSubtests('');
    clearResult();
    document.getElementById('subtestSelect').disabled = true;
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    clearResult();

    const testId = testSel.value;
    const subId = subSel.value;
    const months = monthsFromAgeInput(document.getElementById('ageInput').value);
    const raw = parseNumber(document.getElementById('rawScoreInput').value);

    if (!testId) return alert('נא לבחור מבחן');
    if (!subId) return alert('נא לבחור תת־מבחן');
    if (!Number.isFinite(months)) return alert('גיל לא תקין. הזיני בפורמט שנים:חודשים (למשל 4:3), שנים.חודשים (4.3) או חודשים בלבד.');
    if (!Number.isFinite(raw)) return alert('ציון גולמי לא תקין. הזיני מספר.');

    const norms = findNorms(testId, subId, months);
    if (norms?.error) return alert(norms.error);

    const { mean, sd, band } = norms;
    const z = (raw - mean) / sd;
    renderResult(z, mean, sd, band);
  });
}

init().catch(err => {
  alert('שגיאה באתחול האפליקציה: ' + err.message);
  console.error(err);
});
