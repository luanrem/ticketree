# 04: Record the late fee when the invoice is paid

**Repo:** `billing-api`

**Sub-task:** `ACME-101` (Story `ACME-100`)

**What to build:** Paying an invoice stores the fee that was charged, so later reads do not recalculate it.

**Blocked by:** 02: Expose the late fee in the invoice resource

**Status:** ready-for-agent

- [ ] The stored fee does not change after payment
