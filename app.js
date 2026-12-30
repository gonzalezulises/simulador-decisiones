import * as sim from './engine.js';

const $ = (id) => document.getElementById(id);
const int = new Intl.NumberFormat('es-PA', { maximumFractionDigits: 0 });
const count = (n) => int.format(Math.round(n));
const money = (n) => `$${count(n)}`;
const short = (n) => Math.abs(n) >= 1e6 ? `$${(n / 1e6).toFixed(2)} M` : `$${count(n / 1e3)} mil`;
const pct = (n) => `${Math.round(n * 100)} %`;
const FACTOR = { price: 'el precio', product: 'el producto', brand: 'la marca', loyalty: 'la clientela previa', luck: 'el azar' };
const WEIGHT = { price: 'Precio', product: 'Producto', brand: 'Marca' };

const readSeed = () => {
  const raw = new URLSearchParams(location.search).get('semilla');
  return /^\d{1,6}$/.test(raw ?? '') ? Number(raw) : null;
};
const randomSeed = () => 1 + Math.floor(Math.random() * 99_999);

let game;
let draft;

function start(seed) {
  game = sim.createGame(seed);
  draft = { price: 200, product: 200_000, marketing: 100_000, study: false, forecast: '' };
  history.replaceState(null, '', `?semilla=${seed}`);
  render();
}

function bars(rows, format, max = Math.max(...rows.map((r) => r.amount), 1e-9)) {
  return `<ul class="bars">${rows.map((r) => `<li class="${r.id === 'you' ? 'you' : ''}"><span>${r.name}${r.note ? `<small>${r.note}</small>` : ''}</span><span class="track" aria-hidden="true"><i style="width:${Math.max(0, r.amount / max) * 100}%"></i></span><b>${format(r.amount)}</b></li>`).join('')}</ul>`;
}

const rankingBars = () => bars(sim.ranking(game.companies).map((c) => ({ ...c, amount: c.value, note: c.decision ? `Precio ${money(c.decision.price)}` : '' })), short);

function weights() {
  if (!game.studied) return '';
  return `<section><h2>Estudio de mercado</h2><p class="hint">Peso de cada factor en la compra. Un número mayor pesa más.</p><table><thead><tr><th scope="col">Segmento</th>${Object.values(WEIGHT).map((w) => `<th scope="col">${w}</th>`).join('')}</tr></thead><tbody>${sim.SEGMENTS.map((s) => `<tr><th scope="row">${s.name}</th>${Object.keys(WEIGHT).map((k) => `<td>${s.weights[k].toFixed(1)}</td>`).join('')}</tr>`).join('')}</tbody></table></section>`;
}

function segmentCards(entry) {
  return `<section><h2>Reparto de clientes por segmento</h2><div class="segments">${entry.segments.map((s) => {
    const { rival, factor, gap } = sim.mainGap(s);
    return `<article><h3>${s.name} · ${count(s.size)} clientes</h3>${bars(entry.companies.map((c, i) => ({ id: c.id, name: c.name, amount: s.shares[i] })), pct, 1)}<p class="why">Lo que más te ${gap >= 0 ? 'sumó' : 'restó'} frente a ${entry.companies[rival].name}: <strong>${FACTOR[factor]}</strong>.</p></article>`;
  }).join('')}</div></section>`;
}

function valueChart() {
  if (game.history.length < 2) return '';
  const w = Math.max(280, $('market').clientWidth), h = 240, right = 86, bottom = 24;
  const all = game.history.flatMap((e) => e.companies.map((c) => c.value));
  const lo = Math.min(0, ...all), hi = Math.max(...all);
  const x = (i) => 4 + (i * (w - right - 8)) / (game.history.length - 1);
  const y = (v) => 8 + (1 - (v - lo) / (hi - lo)) * (h - bottom - 16);
  const last = game.companies.map((c) => ({ ...c, y: y(c.value) })).sort((a, b) => a.y - b.y);
  last.forEach((l, i) => { if (i) l.y = Math.max(l.y, last[i - 1].y + 17); });
  const over = Math.max(0, last.at(-1).y - (h - bottom));
  const line = (i) => game.history.map((e, r) => `${x(r)},${y(e.companies[i].value)}`).join(' ');
  return `<section><h2>Valor de las empresas por trimestre</h2><div class="chart"><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${game.companies.map((c) => `${c.name}: ${short(c.value)}`).join('; ')}"><line x1="0" x2="${w - right}" y1="${y(0)}" y2="${y(0)}" stroke="#D3CEC1"/>${[3, 2, 1, 0].map((i) => `<polyline points="${line(i)}" fill="none" stroke="${i ? '#8D918C' : '#00603A'}" stroke-width="${i ? 1.5 : 3}" ${['', '', 'stroke-dasharray="7 4"', 'stroke-dasharray="2 4"'][i]} stroke-linejoin="round" stroke-linecap="round"/>`).join('')}${last.map((l) => `<text class="${l.id}" x="${w - right + 8}" y="${l.y - over + 4}">${l.name}</text>`).join('')}${game.history.map((e, r) => `<text x="${x(r)}" y="${h - 2}" text-anchor="${r ? 'middle' : 'start'}">T${e.round}</text>`).join('')}</svg></div></section>`;
}

function roundFacts(entry) {
  const you = entry.companies[0];
  const place = sim.ranking(entry.companies).findIndex((c) => c.id === 'you') + 1;
  return `<dl class="facts"><div><dt>Posición</dt><dd>${place} de 4<small>Valor: ${short(you.value)}</small></dd></div><div><dt>Clientes</dt><dd>${count(you.customers)}<small>Esperabas ${count(entry.decision.forecast)}</small></dd></div><div><dt>Margen del trimestre</dt><dd>${short(you.income)}<small>Clientes × (precio − $30) × 3 meses</small></dd></div></dl>`;
}

function finalView() {
  const place = sim.ranking(game.companies).findIndex((c) => c.id === 'you') + 1;
  const error = sim.averageForecastError(game.history);
  return `<section><h2>Resultado final: puesto ${place} de 4</h2><dl class="facts"><div><dt>Valor de tu empresa</dt><dd>${short(game.companies[0].value)}</dd></div><div><dt>Error medio de tus pronósticos</dt><dd>${pct(error)}<small>Diferencia entre lo esperado y lo real</small></dd></div><div><dt>Código del mercado</dt><dd>${game.seed}<small>Quien abra tu enlace enfrenta el mismo mercado</small></dd></div></dl></section><section><h2>Clasificación final</h2>${rankingBars()}</section>
  <section><h2>Tus decisiones</h2><table><thead><tr><th scope="col">Trim.</th><th scope="col">Precio</th><th scope="col">Producto</th><th scope="col">Marca</th><th scope="col">Clientes</th></tr></thead><tbody>${game.history.map((e) => `<tr><th scope="row">T${e.round}</th><td>${money(e.decision.price)}</td><td>${count(e.decision.product / 1e3)} mil</td><td>${count(e.decision.marketing / 1e3)} mil</td><td>${count(e.companies[0].customers)}</td></tr>`).join('')}</tbody></table></section>`;
}

function introView() {
  return `<section><h2>Mercado del primer trimestre</h2>${bars(sim.activeSegments(1).map((s) => ({ id: s.id, name: s.name, amount: s.size })), count)}<p class="why">En el trimestre 5 se suman 300 startups. Cada segmento valora distinto el precio, el producto y la marca.</p></section>
  <section><h2>Rivales</h2><dl class="rivals">${game.companies.slice(1).map((c) => `<div><dt>${c.name}</dt><dd>${c.style}</dd></div>`).join('')}</dl></section>
  <section><h2>Cómo se calcula el valor</h2><p class="hint">Margen acumulado + clientes × precio × 12 meses. El presupuesto que no uses se devuelve; no suma valor.</p></section>`;
}

const startupNote = () => game.round === 5 ? '<p class="hint"><strong>Novedad:</strong> este trimestre entran 300 startups al mercado.</p>' : '';

function form() {
  if (game.round > sim.ROUNDS) return `<h2>Partida terminada</h2><p class="hint">Repite el mismo mercado para probar otra estrategia, o empieza en un mercado nuevo.</p><div class="actions"><button type="button" class="main" data-act="repeat">Repetir este mercado</button><button type="button" data-act="new">Mercado nuevo</button><button type="button" data-act="share">Copiar resultado</button></div><p class="hint" id="shared" role="status"></p>`;
  const slider = (key, label, hint, max) => `<div class="slider"><label for="${key}"><span class="label">${label}</span></label><output id="${key}Out" for="${key}"></output><input id="${key}" name="${key}" type="range" min="0" max="${max}" step="10000" value="${draft[key]}"><p class="hint">${hint}</p></div>`;
  return `<div><h2>Trimestre ${game.round}</h2>${startupNote()}</div>
  <fieldset><legend>Precio mensual por cliente</legend><div class="prices">${sim.PRICES.map((p) => `<label><input type="radio" name="price" value="${p.value}" ${p.value === draft.price ? 'checked' : ''}>$${p.value}</label>`).join('')}</div></fieldset>
  ${slider('product', 'Producto', 'Se renueva cada trimestre. Cada tramo rinde menos que el anterior.', sim.MAX_PRODUCT)}
  ${slider('marketing', 'Marca', 'Se acumula, pero pierde 30 % por trimestre.', sim.MAX_MARKETING)}
  ${game.studied ? '' : `<label class="check"><input type="checkbox" name="study" ${draft.study ? 'checked' : ''}><span>Comprar estudio de mercado<span class="hint" style="display:block">${money(sim.STUDY_COST)}, una sola vez. Muestra qué valora cada segmento; lo verás con los resultados.</span></span></label>`}
  <div class="budget" id="budget"><div><span>Presupuesto usado</span><b id="used"></b></div><div class="meter" aria-hidden="true"><i id="m1"></i><i id="m2"></i><i id="m3"></i></div></div>
  <div class="forecast"><label class="label" for="forecast">¿Cuántos clientes esperas?</label><input id="forecast" name="forecast" type="number" inputmode="numeric" min="0" max="${sim.marketSize(game.round)}" step="1" value="${draft.forecast}" aria-describedby="forecastHint error"><p class="hint" id="forecastHint">Hay ${count(sim.marketSize(game.round))} en total. Al final verás tu margen de error.</p></div>
  <p class="error" id="error" role="alert"></p>
  <button class="main" type="submit">Cerrar trimestre</button>`;
}

function showError(text, onForecast = false) {
  $('error').textContent = text;
  $('forecast').setAttribute('aria-invalid', onForecast);
}

function syncBudget() {
  if (game.round > sim.ROUNDS) return;
  const study = draft.study && !game.studied ? sim.STUDY_COST : 0;
  const used = draft.product + draft.marketing + study;
  $('productOut').textContent = money(draft.product);
  $('marketingOut').textContent = money(draft.marketing);
  $('used').textContent = `${money(used)} de ${money(sim.BUDGET)}`;
  [draft.product, draft.marketing, study].forEach((v, i) => { $(`m${i + 1}`).style.width = `${(v / Math.max(used, sim.BUDGET)) * 100}%`; });
  const over = used > sim.BUDGET;
  $('budget').classList.toggle('over', over);
  // En vivo solo se avisa del exceso; el pronóstico se valida al cerrar el trimestre.
  showError(over ? sim.checkDecision({ ...draft, forecast: 0 }, game) : '');
}

function render() {
  const last = game.history.at(-1);
  const over = game.round > sim.ROUNDS;
  $('steps').innerHTML = Array.from({ length: sim.ROUNDS }, (_, i) => `<li class="${i + 1 < game.round ? 'done' : i + 1 === game.round ? 'now' : ''}" ${i + 1 === game.round ? 'aria-current="step"' : ''}>T${i + 1}</li>`).join('');
  $('form').innerHTML = form();
  $('market').innerHTML = !last ? introView() : `${over ? finalView() : `<section><h2>Resultado del trimestre ${last.round}</h2>${roundFacts(last)}<a class="next" href="#form">Decidir el trimestre ${game.round}</a></section><section><h2>Valor de las empresas</h2>${rankingBars()}</section>`}${valueChart()}${segmentCards(last)}${weights()}`;
  syncBudget();
}

$('form').addEventListener('input', (e) => {
  const { name, value, checked } = e.target;
  draft[name] = name === 'study' ? checked : name === 'forecast' ? value : Number(value);
  syncBudget();
});

$('form').addEventListener('submit', (e) => {
  e.preventDefault();
  if (game.round > sim.ROUNDS) return;
  const decision = { ...draft, forecast: draft.forecast === '' ? NaN : Number(draft.forecast) };
  const problem = sim.checkDecision(decision, game);
  if (problem) {
    const onForecast = !sim.checkDecision({ ...decision, forecast: 0 }, game);
    showError(problem, onForecast);
    $(onForecast ? 'forecast' : 'product').focus();
    return;
  }
  game = sim.playRound(game, decision);
  draft.study = false;
  draft.forecast = '';
  render();
  $('market').focus({ preventScroll: true });
  $(matchMedia('(max-width:900px)').matches ? 'market' : 'steps').scrollIntoView();
});

$('form').addEventListener('click', async (e) => {
  const act = e.target.dataset?.act;
  if (act === 'repeat') start(game.seed);
  if (act === 'new') start(randomSeed());
  if (act === 'repeat' || act === 'new') {
    $('board').focus({ preventScroll: true });
    $('steps').scrollIntoView();
  }
  if (act === 'share') {
    const place = sim.ranking(game.companies).findIndex((c) => c.id === 'you') + 1;
    const text = `Terminé en el puesto ${place} de 4 con ${short(game.companies[0].value)} en el simulador de decisiones. Mismo mercado: ${location.origin}${location.pathname}${location.search}`;
    try {
      await navigator.clipboard.writeText(text);
      $('shared').textContent = 'Resultado copiado.';
    } catch {
      $('shared').textContent = text;
    }
  }
});

let width = innerWidth;
addEventListener('resize', () => {
  if (innerWidth === width) return;
  width = innerWidth;
  if (game.history.length > 1) render();
});

start(readSeed() ?? randomSeed());
