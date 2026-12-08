const $ = (id) => document.getElementById(id);
const categories = ['전체', ...Object.keys(groups)];
const icons = ['📜', '💕', '💰', '💼', '🧿', '🌙', '🏡', '✨'];
const escapeCharacters = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'};
let activeCategory = '전체';
let selectedTopic = '';
let report = null;
let activeScreen = 'intro';

function safe(value) {
  return String(value).replace(/[&<>"']/g, (character) => escapeCharacters[character]);
}

function go(id) {
  activeScreen = id;
  document.querySelectorAll('.screen').forEach((screen) => screen.classList.toggle('on', screen.id === id));
  window.scrollTo(0, 0);
}

function renderCatalog() {
  const query = $('search').value.trim().toLowerCase();
  $('tabs').innerHTML = categories.map((category) =>
    `<button class="tab ${category === activeCategory ? 'active' : ''}" data-cat="${safe(category)}">${safe(category)}</button>`
  ).join('');
  let count = 0;
  const sections = Object.entries(groups).map(([category, items], index) => {
    if (activeCategory !== '전체' && activeCategory !== category) return '';
    const matches = items.filter((item) => item.toLowerCase().includes(query));
    if (!matches.length) return '';
    count += matches.length;
    const cards = matches.map((item) => {
      const current = item === selectedTopic;
      return `<button class="card ${current ? 'selected' : ''}" data-item="${safe(item)}"><strong>${safe(item)}</strong><small>${current ? '✓ 선택됨' : '서책 살펴보기'}</small></button>`;
    }).join('');
    return `<h3 class="category">${icons[index]} ${safe(category)} <small>(${matches.length})</small></h3><div class="cards">${cards}</div>`;
  });
  $('catalog').innerHTML = sections.join('') || '<p class="hint">검색 결과가 없습니다. 다른 단어로 찾아보세요.</p>';
  $('count').textContent = `${count}개 표시 · 전체 ${Object.values(groups).flat().length}개 운세 항목`;
  $('chosen').innerHTML = selectedTopic ? `<span class="tag">✦ ${safe(selectedTopic)}</span>` : '운세를 하나 선택해 주세요.';
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-cat],[data-item],[data-go]');
  if (!button) return;
  if (button.dataset.cat) {
    activeCategory = button.dataset.cat;
    renderCatalog();
  }
  if (button.dataset.item) {
    selectedTopic = button.dataset.item;
    renderCatalog();
    $('chosen').scrollIntoView({behavior: 'smooth', block: 'center'});
  }
  if (button.dataset.go) go(button.dataset.go);
});

$('search').oninput = renderCatalog;
$('enter').onclick = $('quick').onclick = $('again').onclick = () => go('browse');
$('toForm').onclick = () => {
  if (!selectedTopic) {
    alert('궁금한 운세를 먼저 선택해 주세요.');
    return;
  }
  $('formTopic').textContent = '✦ ' + selectedTopic;
  go('form');
};
$('calendar').onchange = () => {
  const solar = $('calendar').value === '양력';
  $('solarField').hidden = !solar;
  $('lunarField').hidden = solar;
};
$('unknown').onchange = () => {
  $('time').disabled = $('unknown').checked;
};

function inputBirth() {
  if ($('calendar').value === '양력') {
    return $('birth').checkValidity() ? $('birth').value : '';
  }
  const fields = ['lunarYear', 'lunarMonth', 'lunarDay'].map($);
  if (fields.some((field) => !field.value || !field.checkValidity())) return '';
  return fields.map((field, index) => String(field.valueAsNumber).padStart(index === 0 ? 4 : 2, '0')).join('-');
}

async function requestReading(payload) {
  const headers = {'Content-Type': 'application/json'};
  const response = await fetch('/api/reading', {method: 'POST', headers, body: JSON.stringify(payload)});
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.detail || '서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
  return data;
}

function showChart(chart, aiAvailable) {
  const {payload, name, gender} = report;
  $('reportTitle').textContent = `${name ? name + '님의 ' : ''}${payload.topic}`;
  const profile = [payload.birth, payload.calendar, payload.birth_time || '출생 시간 모름', gender];
  if (payload.calendar !== '양력') profile.push(`양력 환산 ${chart.solar_date}`);
  $('profile').textContent = profile.filter(Boolean).join(' · ');
  $('pillars').innerHTML = chart.pillars.map(({label, hanja, hangul}) =>
    `<div class="paper pillar"><span>${safe(label)}</span><b>${safe(hanja || '—')}</b><span>${safe(hangul || '미확정')}</span></div>`
  ).join('');
  $('elements').textContent = Object.entries(chart.elements).map(([element, count]) => `${element} ${count}`).join(' · ');
  $('chartNote').textContent = chart.time_known
    ? '서울 기준으로 계산한 결과예요.'
    : '출생 시간을 모르면 시주는 비워 둬요. 절기가 바뀌는 날에는 연주나 월주도 미확정으로 표시될 수 있어요. 일주는 입력한 날짜의 낮을 기준으로 계산합니다.';
  $('aiAsk').hidden = !aiAvailable;
  $('aiOutput').textContent = aiAvailable ? '' : 'AI 해설을 준비 중이에요.';
}

$('toResult').onclick = async () => {
  const birth = inputBirth();
  if (!birth) {
    $('formMessage').textContent = '생년월일을 확인해 주세요.';
    return;
  }
  const payload = {
    birth,
    calendar: $('calendar').value,
    birth_time: $('unknown').checked ? null : ($('time').value || null),
    topic: selectedTopic,
  };
  const nextReport = {payload, name: $('name').value.trim(), gender: $('gender').value};
  const button = $('toResult');
  button.disabled = true;
  $('formMessage').textContent = '만세력을 계산하고 있어요…';
  try {
    const {chart, ai_available: aiAvailable} = await requestReading({...payload, action: 'chart'});
    if (activeScreen !== 'form' || selectedTopic !== payload.topic) return;
    report = nextReport;
    showChart(chart, aiAvailable);
    $('formMessage').textContent = '';
    go('result');
  } catch (error) {
    $('formMessage').textContent = error.message;
  } finally {
    button.disabled = false;
  }
};

$('aiAsk').onclick = async () => {
  const current = report;
  $('aiAsk').disabled = true;
  $('aiOutput').textContent = '운세의 핵심을 정리하고 있어요…';
  try {
    const {text, sections} = await requestReading({...current.payload, gender: current.gender, action: 'public_reading'});
    if (current === report) {
      current.aiText = text;
      if (Array.isArray(sections)) {
        $('aiOutput').innerHTML = sections.map(({heading, body}) =>
          `<section class="reading-point"><h4>${safe(heading)}</h4><p>${safe(body)}</p></section>`
        ).join('');
      } else {
        $('aiOutput').textContent = text;
      }
      $('aiAsk').hidden = true;
    }
  } catch (error) {
    if (current === report) $('aiOutput').textContent = error.message;
  } finally {
    $('aiAsk').disabled = false;
  }
};

$('copyReport').onclick = async () => {
  const content = [ $('reportTitle').innerText, report?.aiText,
    ...['profile', 'pillars', 'elements', 'chartNote'].map((id) => $(id).innerText),
  ].filter(Boolean);
  try {
    await navigator.clipboard.writeText(content.join('\n\n'));
    alert('복사했어요.');
  } catch {
    alert('이 브라우저에서는 복사할 수 없어요.');
  }
};
$('printReport').onclick = () => window.print();
renderCatalog();
