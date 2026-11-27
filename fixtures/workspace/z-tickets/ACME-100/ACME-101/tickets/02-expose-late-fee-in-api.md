# 02: Expose the late fee in the invoice resource

**Repo:** `billing-api`

**Sub-task:** `ACME-101` (Story `ACME-100`)

**What to build:** The invoice resource carries `lateFee`, calculated on read.

**Blocked by:** 01: Calculate the late fee of an overdue invoice

**Status:** ready-for-agent

- [ ] `GET /invoices/:id` returns `lateFee`
- [ ] A paid invoice returns the fee it was paid with
