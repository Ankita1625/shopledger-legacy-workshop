'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const config = require('../config');
const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');

function item(hsn, price, qty = 1, extra = {}) {
  return { id: 1, sku: 'TEST-001', name: 'Test product', hsn, price, qty, ...extra };
}

function order(items, coupon = '') {
  return { id: 1, items, coupon };
}

function assertCurrency(actual, expected, message) {
  assert.equal(actual, Math.round((expected + 1e-9) * 100) / 100, message);
}

describe('computeInvoiceFigures GST', () => {
  for (const slab of [
    { hsn: '1006', percent: 5 },
    { hsn: '0405', percent: 12 },
    { hsn: '0902', percent: 18 }
  ]) {
    it(`uses the configured ${slab.percent}% HSN slab (${slab.hsn})`, () => {
      const result = invoice.computeInvoiceFigures(order([item(slab.hsn, 100)]));
      const expectedTax = 100 * slab.percent / 100;
      assert.equal(result.rows[0].gstPercent, slab.percent);
      assertCurrency(result.tax, expectedTax);
      assertCurrency(result.total, 100 + expectedTax);
      assertCurrency(result.cgst + result.sgst, result.tax);
    });
  }

  it('keeps CGST plus SGST equal to total GST for all configured slabs', () => {
    for (const hsn of ['1006', '0405', '0902']) {
      const result = invoice.computeInvoiceFigures(order([item(hsn, 100)]));
      assertCurrency(result.cgst + result.sgst, result.tax, `HSN ${hsn}`);
    }
  });
});

describe('computeInvoiceFigures coupons', () => {
  it('applies the configured FLAT50 discount to an eligible subtotal', () => {
    const result = invoice.computeInvoiceFigures(order([item('1006', 500)], 'FLAT50'));
    assert.equal(result.discount, 50);
  });

  it('calculates WELCOME as a percentage of the eligible subtotal', () => {
    const result = invoice.computeInvoiceFigures(order([item('1006', 500)], 'WELCOME'));
    assert.equal(result.discount, 25);
  });

  it('respects the configured SAVE10 maximum discount', () => {
    assert.equal(config.coupons.SAVE10.maxDiscount, 150);
    const result = invoice.computeInvoiceFigures(order([item('1006', 2000)], 'SAVE10'));
    assert.equal(result.discount, 150);
  });

  it('does not discount an unknown coupon', () => {
    const result = invoice.computeInvoiceFigures(order([item('1006', 500)], 'NOT_A_COUPON'));
    assert.equal(result.discount, 0);
  });

  it('does not apply SAVE10 below its configured minimum subtotal', () => {
    assert.equal(config.coupons.SAVE10.minOrder, 500);
    const result = invoice.computeInvoiceFigures(order([item('1006', 499)], 'SAVE10'));
    assert.equal(result.discount, 0);
  });

  it('does not apply the configured inactive DIWALI20 coupon', () => {
    assert.equal(config.coupons.DIWALI20.active, false);
    const result = invoice.computeInvoiceFigures(order([item('1006', 1500)], 'DIWALI20'));
    assert.equal(result.discount, 0);
  });
});

describe('computeInvoiceFigures rounding', () => {
  it('rounds a fractional-cent line tax consistently with pricing', () => {
    const items = [item('1006', 0.1)];
    const expected = pricing.computeTotals(items, '');
    const result = invoice.computeInvoiceFigures(order(items));
    assert.equal(result.rows[0].lineTax, 0.01);
    assert.equal(result.tax, expected.tax);
    assertCurrency(result.cgst + result.sgst, result.tax);
  });

  it('uses the same rounded aggregate for multi-line fractional-cent taxes', () => {
    const items = [item('1006', 0.1), item('1006', 0.1, 1, { id: 2, sku: 'TEST-002' })];
    const expected = pricing.computeTotals(items, '');
    const result = invoice.computeInvoiceFigures(order(items));
    assert.equal(result.tax, expected.tax);
    assertCurrency(result.cgst + result.sgst, result.tax);
  });
});

describe('invoice and stored order totals', () => {
  const cases = [
    { name: 'mixed HSN rates without a coupon', items: [item('1006', 100), item('0405', 100, 1, { id: 2 })], coupon: '' },
    { name: 'eligible flat coupon', items: [item('0902', 400)], coupon: 'FLAT50' },
    { name: 'eligible percentage coupon', items: [item('1006', 1000)], coupon: 'SAVE10' }
  ];

  for (const testCase of cases) {
    it(`matches pricing totals for ${testCase.name}`, () => {
      const ledgerTotals = pricing.computeTotals(testCase.items, testCase.coupon);
      const storedOrder = {
        ...order(testCase.items, testCase.coupon),
        subtotal: ledgerTotals.subtotal,
        discount: ledgerTotals.discount,
        tax: ledgerTotals.tax,
        total: ledgerTotals.total
      };
      const figures = invoice.computeInvoiceFigures(storedOrder);
      assert.equal(figures.subtotal, storedOrder.subtotal);
      assert.equal(figures.discount, storedOrder.discount);
      assert.equal(figures.tax, storedOrder.tax);
      assert.equal(figures.total, storedOrder.total);
      assertCurrency(figures.cgst + figures.sgst, figures.tax);
    });
  }
});
