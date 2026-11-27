# 03: Round the late fee per invoice

**Repo:** `billing-api`

**Sub-task:** `ACME-101` (Story `ACME-100`)

**What to build:** The fee is rounded once, on the invoice total (ADR 0001).

**Blocked by:** 01: Calculate the late fee of an overdue invoice

**Status:** ready-for-agent

- [ ] Three lines of 0.333 round to 1.00, not 0.99
