// Motor del simulador: funciones puras, sin DOM ni red. La misma semilla y las mismas decisiones dan la misma partida.

export const ROUNDS = 8;
export const BUDGET = 500_000;
export const STUDY_COST = 30_000;
export const COST_PER_CUSTOMER = 30; // al mes
export const MONTHS_PER_ROUND = 3;
export const PRICES = [
  { value: 100, score: 3.5 },
  { value: 200, score: 2.5 },
  { value: 350, score: 1.5 },
  { value: 500, score: 0.5 },
];
export const MAX_PRODUCT = 400_000;
export const MAX_MARKETING = 350_000;

// Cada tramo rinde menos que el anterior.
const PRODUCT_TIERS = [[100_000, 2], [200_000, 1.5], [300_000, 0.8], [400_000, 0.4]];
const MARKETING_TIERS = [[50_000, 0.6], [150_000, 0.4], [250_000, 0.2], [350_000, 0.1]];
const AWARENESS_DECAY = 0.3;
const LOYALTY = 1.5;
const NOISE = 0.5;
const EULER = 0.5772156649015329;

export const SEGMENTS = [
  { id: 'enterprise', name: 'Corporativo', size: 200, from: 1, weights: { price: 0.8, product: 1.4, brand: 0.9 } },
  { id: 'midmarket', name: 'Mediana empresa', size: 500, from: 1, weights: { price: 1.0, product: 1.0, brand: 1.1 } },
  { id: 'smb', name: 'Pequeña empresa', size: 800, from: 1, weights: { price: 1.3, product: 0.6, brand: 0.5 } },
  { id: 'startup', name: 'Startups', size: 300, from: 5, weights: { price: 1.0, product: 1.2, brand: 0.4 } },
];

export const activeSegments = (round) => SEGMENTS.filter((s) => round >= s.from);
export const marketSize = (round) => activeSegments(round).reduce((sum, s) => sum + s.size, 0);

function tiered(spend, tiers) {
  let score = 0;
  let floor = 0;
  for (const [cap, points] of tiers) {
    score += (Math.max(0, Math.min(spend, cap) - floor) / (cap - floor)) * points;
    floor = cap;
  }
  return score;
}
export const productScore = (spend) => tiered(spend, PRODUCT_TIERS);
export const awarenessGain = (spend) => tiered(spend, MARKETING_TIERS);

// Si entre todos gastan más del 45 % del presupuesto conjunto en lo mismo, rinde menos (hasta 30 %).
export function crowding(total, collectiveBudget) {
  const excess = total / collectiveBudget - 0.45;
  return excess <= 0 ? 1 : Math.max(0.7, 1 - (excess / 0.55) * 0.3);
}

export function logit(utilities) {
  const max = Math.max(...utilities);
  const exp = utilities.map((u) => Math.exp(u - max));
  const sum = exp.reduce((a, b) => a + b, 0);
  return exp.map((e) => e / sum);
}

export function createRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Gumbel de media cero: el azar de cada segmento no favorece a nadie de antemano.
function gumbel(rng) {
  const u = Math.min(1 - Number.EPSILON, Math.max(Number.EPSILON, rng()));
  return -NOISE * Math.log(-Math.log(u)) - EULER * NOISE;
}

const COMPANIES = [
  { id: 'you', name: 'Tu empresa', style: '' },
  { id: 'volume', name: 'Bajío', style: 'Precio bajo y volumen' },
  { id: 'premium', name: 'Cumbre', style: 'Producto caro y pocos clientes' },
  { id: 'follower', name: 'Espejo', style: 'Copia a quien va ganando' },
];

export function createGame(seed) {
  return {
    seed: seed >>> 0,
    round: 1,
    studied: false,
    history: [],
    companies: COMPANIES.map((c) => ({ ...c, cash: 0, awareness: 0, customers: 0, value: 0, shares: {}, decision: null })),
  };
}

const step = (n) => Math.round(n / 10_000) * 10_000;

function rivalDecision(company, game, rng) {
  const jitter = (n) => step(n * (0.9 + rng() * 0.2));
  if (company.id === 'volume') return { price: 100, product: jitter(200_000), marketing: jitter(100_000) };
  if (company.id === 'premium') return { price: 350, product: jitter(300_000), marketing: jitter(120_000) };
  const leader = game.companies.filter((c) => c.id !== 'follower').sort((a, b) => b.value - a.value)[0];
  if (!leader.decision) return { price: 200, product: jitter(200_000), marketing: jitter(150_000) };
  const product = Math.min(MAX_PRODUCT, jitter(leader.decision.product));
  return { price: leader.decision.price, product, marketing: Math.min(MAX_MARKETING, BUDGET - product, jitter(leader.decision.marketing)) };
}

export function checkDecision(d, game) {
  const study = d.study && !game.studied ? STUDY_COST : 0;
  if (!PRICES.some((p) => p.value === d.price)) return 'Elige uno de los cuatro precios.';
  if (!(d.product >= 0 && d.product <= MAX_PRODUCT) || !(d.marketing >= 0 && d.marketing <= MAX_MARKETING)) return 'La inversión está fuera de rango.';
  const over = d.product + d.marketing + study - BUDGET;
  if (over > 0) return `Te pasaste por $${over.toLocaleString('en-US')}. Baja Producto o Marca.`;
  const total = marketSize(game.round);
  if (!(Number.isInteger(d.forecast) && d.forecast >= 0 && d.forecast <= total)) return `Escribe un número entero de clientes entre 0 y ${total.toLocaleString('en-US')}.`;
  return null;
}

/** Resuelve una ronda y devuelve la partida nueva; no modifica la que recibe. */
export function playRound(game, decision) {
  if (game.round > ROUNDS) throw new Error('La partida ya terminó.');
  const problem = checkDecision(decision, game);
  if (problem) throw new Error(problem);

  // El azar depende solo de semilla y ronda: dos personas con la misma semilla enfrentan el mismo mercado.
  const rng = createRng(game.seed + game.round * 7919);
  const decisions = game.companies.map((c) =>
    c.id === 'you' ? { price: decision.price, product: decision.product, marketing: decision.marketing } : rivalDecision(c, game, rng));
  const collective = BUDGET * game.companies.length;
  const productCrowd = crowding(decisions.reduce((s, d) => s + d.product, 0), collective);
  const marketingCrowd = crowding(decisions.reduce((s, d) => s + d.marketing, 0), collective);
  const awareness = game.companies.map((c, i) =>
    Math.min(1, c.awareness * (1 - AWARENESS_DECAY) + awarenessGain(decisions[i].marketing) * marketingCrowd));

  const segments = activeSegments(game.round).map((segment) => {
    const parts = game.companies.map((c, i) => ({
      price: segment.weights.price * PRICES.find((p) => p.value === decisions[i].price).score,
      product: segment.weights.product * productScore(decisions[i].product) * productCrowd,
      brand: segment.weights.brand * awareness[i],
      loyalty: LOYALTY * (c.shares[segment.id] ?? 0),
      luck: gumbel(rng),
    }));
    const shares = logit(parts.map((p) => p.price + p.product + p.brand + p.loyalty + p.luck));
    return { id: segment.id, name: segment.name, size: segment.size, parts, shares };
  });

  const companies = game.companies.map((c, i) => {
    const d = decisions[i];
    const customers = segments.reduce((s, seg) => s + seg.shares[i] * seg.size, 0);
    const income = customers * (d.price - COST_PER_CUSTOMER) * MONTHS_PER_ROUND;
    // El presupuesto sin usar se devuelve: si contara como caja, no invertir sería la mejor estrategia.
    const cash = c.cash + income;
    return {
      ...c, decision: d, customers, cash, awareness: awareness[i], income,
      value: cash + customers * d.price * 12,
      shares: Object.fromEntries(segments.map((s) => [s.id, s.shares[i]])),
    };
  });

  const you = companies[0];
  const entry = { round: game.round, decision, segments, companies, forecastError: Math.abs(decision.forecast - you.customers) / Math.max(1, you.customers) };
  return { ...game, round: game.round + 1, studied: game.studied || Boolean(decision.study), companies, history: [...game.history, entry] };
}

/** Factor que más explica por qué ganaste o perdiste el segmento frente a la mejor rival. */
export function mainGap(segment) {
  const rival = segment.shares.reduce((best, s, i) => (i > 0 && (best === 0 || s > segment.shares[best]) ? i : best), 0);
  const sign = segment.shares[0] >= segment.shares[rival] ? 1 : -1;
  const [factor, gap] = Object.keys(segment.parts[0])
    .map((k) => [k, segment.parts[0][k] - segment.parts[rival][k]])
    .sort((a, b) => sign * (b[1] - a[1]))[0];
  return { rival, factor, gap };
}

export const ranking = (companies) => [...companies].sort((a, b) => b.value - a.value);
export const averageForecastError = (history) => history.reduce((s, h) => s + h.forecastError, 0) / history.length;
