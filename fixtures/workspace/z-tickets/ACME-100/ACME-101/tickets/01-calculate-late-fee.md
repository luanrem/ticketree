# 01: Calculate the late fee of an overdue invoice

**Repo:** `billing-api`

**Sub-task:** `ACME-101` (Story `ACME-100`)

**What to build:** A function that takes an invoice and a date and returns the late fee, zero inside the grace period.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Returns zero on the due date
- [ ] Returns zero on the last day of the grace period
- [ ] Returns the daily rate times the days overdue after it
