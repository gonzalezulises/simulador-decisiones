import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../engine.js';

const decision = { price: 200, product: 300_000, marketing: 100_000, study: false, forecast: 400 };
const play = (seed, d, rounds = sim.ROUNDS) => {
  let game = sim.createGame(seed);
  for (let r = 0; r < rounds; r++) game = sim.playRound(game, d);
  return game;
};

test('misma semilla y mismas decisiones dan la misma partida', () => {
  assert.deepEqual(play(7, decision), play(7, decision));
  assert.notDeepEqual(play(7, decision).companies, play(8, decision).companies);
});

test('los clientes repartidos suman el tamaño de cada segmento', () => {
  for (const { segments, companies } of play(3, decision).history) {
    for (const s of segments) assert.ok(Math.abs(s.shares.reduce((a, b) => a + b, 0) - 1) < 1e-9);
    const total = segments.reduce((a, s) => a + s.size, 0);
    assert.ok(Math.abs(companies.reduce((a, c) => a + c.customers, 0) - total) < 1e-6);
  }
});

test('cada tramo de inversión rinde menos que el anterior', () => {
  const gains = [1, 2, 3, 4].map((n) => sim.productScore(n * 100_000) - sim.productScore((n - 1) * 100_000));
  assert.deepEqual(gains, [...gains].sort((a, b) => b - a));
  assert.ok(gains.at(-1) > 0);
});

test('la saturación empieza en 45 % y no baja de 0,7', () => {
  assert.equal(sim.crowding(45, 100), 1);
  assert.ok(sim.crowding(60, 100) < 1);
  assert.equal(sim.crowding(500, 100), 0.7);
});

test('las startups entran en el trimestre 5', () => {
  const { history } = play(1, decision);
  assert.deepEqual(history.map((h) => h.segments.length), [3, 3, 3, 3, 4, 4, 4, 4]);
});

test('rechaza decisiones inválidas y no deja jugar una partida terminada', () => {
  const game = sim.createGame(1);
  const bad = [{ price: 150 }, { product: 400_000, marketing: 200_000 }, { product: -1 }, { forecast: NaN }, { forecast: 1.5 }, { forecast: 1501 }, { forecast: -5 }, { product: 400_000, marketing: 100_000, study: true }];
  for (const change of bad) assert.throws(() => sim.playRound(game, { ...decision, ...change }));
  assert.throws(() => sim.playRound(play(1, decision), decision), /terminó/);
});

test('la explicación de cada segmento coincide con quién ganó', () => {
  for (let seed = 0; seed < 50; seed++) {
    for (const h of play(seed, decision).history) {
      for (const s of h.segments) {
        const { rival, gap } = sim.mainGap(s);
        assert.equal(Math.sign(gap), Math.sign(s.shares[0] - s.shares[rival]));
      }
    }
  }
});

test('los rivales respetan el presupuesto', () => {
  for (let seed = 0; seed < 50; seed++) {
    for (const h of play(seed, { ...decision, product: 400_000 }).history) {
      for (const c of h.companies) assert.ok(c.decision.product + c.decision.marketing <= sim.BUDGET);
    }
  }
});

test('equilibrio: no invertir casi nunca gana y ninguna estrategia fija gana siempre', () => {
  const wins = (d) => Array.from({ length: 100 }, (_, s) => play(s * 31 + 5, d)).filter((g) => sim.ranking(g.companies)[0].id === 'you').length;
  assert.ok(wins({ ...decision, product: 0, marketing: 0 }) < 20);
  for (const price of [100, 200, 350, 500]) {
    for (const product of [200_000, 300_000, 400_000]) assert.ok(wins({ ...decision, price, product }) < 80);
  }
});
