'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const orders = require('../lib/orders');
const ledger = require('../lib/ledger');
const dates = require('../lib/dates');

function order(id, date) {
  return { id, date, status: 'completed' };
}

function orderDb(rows) {
  return { orders: rows };
}

function customerDb() {
  return {
    nextSettlementId: 501,
    settlements: [],
    customers: [{
      id: 1,
      name: 'Meera Joshi',
      openingBalance: 450,
      totalBilled: 1982.01,
      totalSettled: 1200
    }]
  };
}

function assertSettlement(db, amount, expectedAmount, expectedSettled, expectedBalance) {
  const result = ledger.recordSettlement(db, 1, amount, 'upi', 'Regression test');
  assert.equal(result.ok, true);
  assert.equal(typeof result.customer.totalSettled, 'number');
  assert.equal(result.customer.totalSettled, expectedSettled);
  assert.equal(typeof result.customer.balance, 'number');
  assert.equal(result.customer.balance, expectedBalance);
  assert.equal(result.settlement.amount, expectedAmount);
  assert.equal(typeof result.settlement.amount, 'number');
  assert.equal(result.customer.totalSettled, 1200 + result.settlement.amount);
  assert.equal(result.customer.balance, Math.round((450 + 1982.01 - result.customer.totalSettled + 1e-9) * 100) / 100);
  assert.equal(db.settlements.length, 1);
  assert.equal(db.settlements[0].amount, result.settlement.amount);
}

describe('orders.list chronological sorting', () => {
  it('sorts newest first across months and years', () => {
    const db = orderDb([
      order(1001, '28/12/2021'),
      order(1004, '30/01/2022'),
      order(1008, '15/03/2022'),
      order(1010, '02/01/2023')
    ]);

    assert.deepEqual(orders.list(db).map((entry) => entry.id), [1010, 1008, 1004, 1001]);
  });

  it('sorts ISO YYYY-MM-DD order dates chronologically with stored dates', () => {
    const db = orderDb([
      order(1, '31/12/2021'),
      order(2, '2022-01-01'),
      order(3, '02/01/2022'),
      order(4, '2023-01-01')
    ]);

    assert.deepEqual(orders.list(db).map((entry) => entry.id), [4, 3, 2, 1]);
  });

  it('orders same-day records deterministically by descending id', () => {
    const db = orderDb([
      order(1008, '15/03/2022'),
      order(1009, '15/03/2022'),
      order(1007, '15/03/2022')
    ]);

    assert.deepEqual(orders.list(db).map((entry) => entry.id), [1009, 1008, 1007]);
  });
});

describe('orders.list date-range filtering', () => {
  it('includes both endpoints for a same-month range', () => {
    const db = orderDb([
      order(1, '09/03/2022'),
      order(2, '10/03/2022'),
      order(3, '15/03/2022'),
      order(4, '16/03/2022')
    ]);

    assert.deepEqual(orders.list(db, { from: '2022-03-10', to: '2022-03-15' }).map((entry) => entry.id), [3, 2]);
  });

  it('filters a range spanning two months', () => {
    const db = orderDb([
      order(1, '31/01/2022'),
      order(2, '01/02/2022'),
      order(3, '28/02/2022'),
      order(4, '01/03/2022')
    ]);

    assert.deepEqual(orders.list(db, { from: '2022-02-01', to: '2022-02-28' }).map((entry) => entry.id), [3, 2]);
  });

  it('filters a range spanning two years', () => {
    const db = orderDb([
      order(1, '31/12/2021'),
      order(2, '01/01/2022'),
      order(3, '02/01/2022'),
      order(4, '01/01/2023')
    ]);

    assert.deepEqual(orders.list(db, { from: '2021-12-31', to: '2022-01-02' }).map((entry) => entry.id), [3, 2, 1]);
  });

  it('accepts stored DD/MM/YYYY values as range boundaries', () => {
    const db = orderDb([
      order(1, '14/03/2022'),
      order(2, '15/03/2022'),
      order(3, '16/03/2022')
    ]);

    assert.deepEqual(orders.list(db, { from: '15/03/2022', to: '15/03/2022' }).map((entry) => entry.id), [2]);
  });

  it('returns no sortable key for malformed or impossible dates', () => {
    assert.equal(dates.toSortableDateKey('not-a-date'), null);
    assert.equal(dates.toSortableDateKey('31/02/2022'), null);
    assert.equal(dates.toSortableDateKey('2022-13-01'), null);
  });

  it('sorts invalid order dates after valid dates and excludes them under date filters', () => {
    const db = orderDb([
      order(1, '31/02/2022'),
      order(2, '2022-03-15'),
      order(3, '14/03/2022')
    ]);

    assert.deepEqual(orders.list(db).map((entry) => entry.id), [2, 3, 1]);
    assert.deepEqual(orders.list(db, { from: '2022-03-01' }).map((entry) => entry.id), [2, 3]);
  });
});

describe('ledger.recordSettlement numeric amount handling', () => {
  it('records a string amount "500" as numeric totals and balance', () => {
    assertSettlement(customerDb(), '500', 500, 1700, 732.01);
  });

  it('records a numeric amount 500 consistently', () => {
    assertSettlement(customerDb(), 500, 500, 1700, 732.01);
  });

  it('records a decimal string amount consistently', () => {
    assertSettlement(customerDb(), '12.34', 12.34, 1212.34, 1219.67);
  });

  for (const [label, amount] of [
    ['zero', 0],
    ['negative', -1],
    ['empty', ''],
    ['nonnumeric', 'abc']
  ]) {
    it(`rejects ${label} settlement amounts without changing the ledger`, () => {
      const db = customerDb();
      const result = ledger.recordSettlement(db, 1, amount, 'upi', 'Invalid test');

      assert.equal(result.ok, false);
      assert.equal(db.customers[0].totalSettled, 1200);
      assert.equal(typeof db.customers[0].totalSettled, 'number');
      assert.equal(db.customers[0].balance, undefined);
      assert.equal(db.settlements.length, 0);
      assert.equal(db.nextSettlementId, 501);
    });
  }
});

describe('customer settlement HTTP route', () => {
  it('returns HTTP 400 when the ledger rejects an invalid amount', () => {
    const routePath = require.resolve('../routes/customers');
    const isolatedDb = {
      customers: [{ id: 1, name: 'Meera Joshi', openingBalance: 450, totalBilled: 1982.01, totalSettled: 1200 }],
      settlements: [],
      nextSettlementId: 501
    };
    let handler;
    const expressStub = {
      Router() {
        return {
          get() {},
          post(path, routeHandler) {
            if (path === '/customers/:id/settle') handler = routeHandler;
          }
        };
      }
    };
    const storeStub = { read: () => isolatedDb };
    const originalLoad = Module._load;

    try {
      Module._load = function (request, parent) {
        if (request === 'express') return expressStub;
        if (request === '../lib/store' && parent && parent.filename === routePath) return storeStub;
        return originalLoad.apply(this, arguments);
      };
      delete require.cache[routePath];
      require(routePath);
    } finally {
      Module._load = originalLoad;
      delete require.cache[routePath];
    }

    assert.equal(typeof handler, 'function');
    const response = {
      statusCode: null,
      body: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(body) {
        this.body = body;
        return this;
      }
    };

    handler({ params: { id: '1' }, body: { amount: 'not-a-number' } }, response);

    assert.equal(response.statusCode, 400);
    assert.match(response.body.error, /finite number greater than zero/);
    assert.equal(isolatedDb.settlements.length, 0);
  });
});
