'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const inventory = require('../lib/inventory');
const orders = require('../lib/orders');

function product(id, stock, reserved = 0) {
  return { id, name: `Product ${id}`, stock, reserved };
}

function pendingOrder(id, items) {
  return {
    id,
    status: 'pending',
    paymentMode: 'cash',
    items
  };
}

function cancellationDb(products, order) {
  return { products, orders: [order] };
}

describe('inventory availability at the last sellable unit', () => {
  it('allows selling quantity 1 when physical stock is 1 and none is reserved', () => {
    const products = [product(1, 1, 0)];
    const items = [{ id: 1, qty: 1 }];

    assert.deepEqual(inventory.check(products, items), { ok: true });
    inventory.reserve(products, items);
    assert.equal(products[0].stock, 0);
    assert.equal(products[0].reserved, 0);
    assert.equal(inventory.getSellableStock(products[0]), 0);
  });

  it('rejects selling quantity 2 when only 1 unit is sellable', () => {
    const products = [product(1, 1, 0)];

    const result = inventory.check(products, [{ id: 1, qty: 2 }]);

    assert.equal(result.ok, false);
    assert.match(result.msg, /1 sellable available/);
    assert.equal(products[0].stock, 1);
    assert.equal(products[0].reserved, 0);
  });

  it('allows and reserves the one sellable unit when 3 of 4 physical units are reserved', () => {
    const products = [product(1, 4, 3)];
    const items = [{ id: 1, qty: 1 }];

    assert.deepEqual(inventory.check(products, items), { ok: true });
    inventory.reserve(products, items);
    assert.equal(products[0].stock, 3);
    assert.equal(products[0].reserved, 3);
    assert.equal(inventory.getSellableStock(products[0]), 0);
  });
});

describe('stock restoration when cancelling pending orders', () => {
  it('restores physical stock for order items keyed by id', () => {
    const products = [product(1, 3, 0)];
    const order = pendingOrder(1001, [{ id: 1, qty: 2 }]);
    const db = cancellationDb(products, order);

    const result = orders.cancel(db, 1001, 'Regression test cancellation');

    assert.equal(result.ok, true);
    assert.equal(order.status, 'cancelled');
    assert.equal(products[0].stock, 5);
    assert.equal(products[0].reserved, 0);
  });

  it('restores each product independently for a multi-item order', () => {
    const products = [product(1, 3, 1), product(2, 8, 2), product(3, 0, 0)];
    const order = pendingOrder(1002, [
      { id: 1, qty: 2 },
      { id: 2, qty: 3 }
    ]);
    const db = cancellationDb(products, order);

    const result = orders.cancel(db, 1002, 'Regression test cancellation');

    assert.equal(result.ok, true);
    assert.deepEqual(products.map((entry) => entry.stock), [5, 11, 0]);
    assert.deepEqual(products.map((entry) => entry.reserved), [1, 2, 0]);
  });

  it('does not restore stock again when the same order is cancelled twice', () => {
    const products = [product(1, 3, 0)];
    const order = pendingOrder(1003, [{ id: 1, qty: 2 }]);
    const db = cancellationDb(products, order);

    const first = orders.cancel(db, 1003, 'First cancellation');
    assert.equal(first.ok, true);
    assert.equal(products[0].stock, 5);

    const second = orders.cancel(db, 1003, 'Repeated cancellation');
    assert.equal(second.ok, false);
    assert.match(second.error, /already cancelled/);
    assert.equal(products[0].stock, 5);
  });
});
