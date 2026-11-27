# Late fees on invoices

## Problem

Invoices paid late cost the company money and nothing on the invoice says so.

## Solution

The billing API calculates a late fee per overdue invoice. The web app shows it.

## Implementation Decisions

- `billing-api` (Sub-task `ACME-101`) owns the calculation and exposes `lateFee` on the invoice resource.
- `web-app` (Sub-task `ACME-102`) reads `lateFee` and renders it. It never calculates.
