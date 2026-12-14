// An optional fragment keeps a chosen quote shareable without indexing filter URLs.
// No fields from the contact form are written to URLs or storage.
const {areas, rates, terms} = {{PRICES}};
const valid = /^#c-([0-6])-([0-3]{1,4})-(1|3|6|12)(?:-(ad|bot))?$/;
const saved = () => {try {return sessionStorage.getItem('ndm-quote');} catch {return null;}};
const parts = () => valid.exec(location.hash) || valid.exec(saved()) || valid.exec('#c-3-2-1');
const state = {};
function read() {
  const [,size,selected,months,topic] = parts();
  state.size = +size;
  state.selected = new Set([...selected].map(Number));
  state.months = +months;
  if(one('#topic')) one('#topic').value = ['#bot','#uk'].includes(location.hash) ? location.hash.slice(1) : topic || 'ad';
}
function fragment() {
  return '#c-'+state.size+'-'+[...state.selected].sort().join('')+'-'+state.months;
}
function remember() {
  try {sessionStorage.setItem('ndm-quote',fragment());} catch {}
}
function linkQuote(element, hash) {
  if (element) element.href = element.href.split('#')[0] + hash;
}
let calculation;
function update() {
  const {size, months} = state;
  const chosen = areas.filter((area,index) => state.selected.has(index));
  const names = chosen.map(area => area.name).join(', ');
  const count = chosen.reduce((n,area) => n + area.lifts,0);
  const rate = rates[size], term = terms[months];
  const {geo, monthly, total} = calculate(rate, count, chosen.length, months, term);
  const lifts = count + ' ' + plural(count,'лифт','лифта','лифтов');
  const duration = months + ' ' + plural(months, 'месяц','месяца','месяцев');
  const choice = 'A' + (size+1) + ' · ' + (chosen.length === 4 ? 'Весь город' : names) + ' · ' + duration;
  all('[data-zone]').forEach(el => pressed(el, state.selected.has(Number(el.dataset.zone))));
  if (one('#coverage')) {
    one('#coverage').textContent = 'В расчёте ' + lifts;
    linkQuote(one('[data-calculate]'),fragment());
  }
  if (one('#price')) {
    {{CALCULATOR}}
    linkQuote(one('[data-request=ad]'),fragment()+'-ad');
  }
  if (one('#topic')) {
    one('#selection').hidden = one('#topic').value === 'uk';
    calculation = choice + ' · ' + lifts + '\n' + amount(monthly) + '/мес. За размещение ' + amount(total);
    if (one('#topic').value === 'bot') {
      calculation += '\nСтоимость бота рассчитывается отдельно.';
      if (size > 4) calculation += '\nДля QR-кода нужен формат A5 или крупнее. Уточните стоимость замены формата.';
    }
    one('#selection span').textContent = calculation;
    linkQuote(one('#selection a'),fragment());
  }
  remember();
}
function changed() {
  if (valid.test(location.hash)) history.replaceState(null,'',fragment());
  update();
}
listen('[data-zone]', el => {
  const k = Number(el.dataset.zone);
  if (!state.selected.has(k)) state.selected.add(k);
  else if (state.selected.size > 1) state.selected.delete(k);
  else {
    one('#coverage,#choice').textContent = 'Для расчёта нужна хотя бы одна зона';
    setTimeout(update, 2200);
    return;
  }
  changed();
});
listen('[data-all]', () => {state.selected = state.selected.size === 4 ? new Set([2]) : new Set([0,1,2,3]); changed();});
listen('[data-size]', el => {state.size = Number(el.dataset.size);changed();});
listen('[data-months]', el => {state.months=Number(el.dataset.months);changed();});
one('#topic')?.addEventListener('change', update);
listen('[data-jump]', () => {
  one('dialog[open]')?.close();
  one('#address').focus({preventScroll:true});
  one('#addresses').scrollIntoView();
});
listen('[data-house]', el => {
  state.selected = new Set([Number(el.dataset.house)]);
  update();
  location.assign(one('[data-calculate]').href);
});
function loadQuote() {read();update();}
loadQuote();
window.addEventListener('hashchange',loadQuote);
window.addEventListener('pageshow', event => {if (event.persisted) loadQuote();});
