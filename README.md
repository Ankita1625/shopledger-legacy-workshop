# ShopLedger – Legacy Application Improvement

A Node.js-based shop management and billing application enhanced through three software maintenance and debugging tasks using OpenAI Codex.

## Project Overview

ShopLedger is a legacy retail management application designed to support shop operations, including product inventory, order management, invoicing, GST calculations, and customer settlements.

This project focuses on understanding an existing codebase, identifying functional defects, implementing targeted fixes, and building regression tests to improve application reliability.

## Technologies Used

- **JavaScript**
- **Node.js**
- **Express.js**
- **HTML5**
- **CSS3**
- **Vanilla JavaScript**
- **Node.js Test Runner**
- **Git and GitHub**
- **OpenAI Codex CLI**

## Workshop Tasks Completed

### Ticket 1 – Invoice and GST Calculation Fixes

**Problems addressed:**
- Incorrect GST calculations across different HSN tax slabs.
- Invoice totals not matching checkout totals.
- Incorrect coupon discount calculations.
- Inconsistent rounding of tax amounts.

**Improvements:**
- Unified invoice calculations with the existing pricing module.
- Applied configured HSN-based GST rates.
- Corrected coupon eligibility and discount limits.
- Improved consistency in line-level and aggregate rounding.

### Ticket 2 – Order History and Customer Khata

**Problems addressed:**
- Incorrect chronological order sorting.
- Date-range filtering issues.
- Incorrect customer settlement calculations caused by string concatenation.

**Improvements:**
- Implemented chronological order sorting.
- Corrected inclusive date-range filtering.
- Added proper numeric validation for settlement amounts.
- Ensured customer balances are calculated consistently.
- Added regression coverage for invalid settlement requests.

### Ticket 3 – Inventory and Order Cancellation

**Problems addressed:**
- Incorrect rejection of sales when exactly one sellable unit remained.
- Stock not being restored when pending orders were cancelled.

**Improvements:**
- Corrected inventory availability validation.
- Implemented safe physical stock restoration.
- Added support for multi-product order restoration.
- Prevented duplicate stock restoration during repeated cancellation.
- Added validation before modifying inventory.

## Testing and Validation

A regression test suite was created using the built-in Node.js test runner.

**Run the tests:**

```bash
npm test
```

### Test Results

| Metric | Result |
|---|---:|
| Total tests | 38 |
| Passed | 38 |
| Failed | 0 |
| Test suites | 10 |

All 38 regression tests passed successfully.

## Project Structure

```text
shopledger-legacy-workshop/
│
├── config.js
├── server.js
├── package.json
├── .gitignore
│
├── lib/
│   ├── coupons.js
│   ├── dates.js
│   ├── inventory.js
│   ├── invoice.js
│   ├── ledger.js
│   ├── orders.js
│   ├── pricing.js
│   ├── reports.js
│   ├── store.js
│   └── tax.js
│
├── public/
│   ├── css/
│   ├── js/
│   └── index.html
│
├── routes/
│   ├── customers.js
│   ├── orders.js
│   ├── products.js
│   └── reports.js
│
└── test/
    ├── inventory-cancellation.test.js
    ├── invoice.test.js
    └── order-khata.test.js
```

## Key Learnings

- Understanding and debugging legacy codebases.
- Identifying root causes of functional defects.
- Working with modular Node.js applications.
- Implementing reliable financial calculations.
- Handling inventory and order lifecycle operations.
- Writing regression tests for existing functionality.
- Using Git, GitHub, and Codex CLI in a development workflow.

## Development Approach

The project followed a structured approach:

1. Investigate the existing implementation.
2. Identify the root cause of each issue.
3. Implement focused code changes.
4. Add regression tests.
5. Run the complete test suite.
6. Review changes before committing and publishing.

## Repository

**GitHub:** https://github.com/Ankita1625/shopledger-legacy-workshop

---

*Project completed as part of a Codex-based legacy application improvement workshop.*
