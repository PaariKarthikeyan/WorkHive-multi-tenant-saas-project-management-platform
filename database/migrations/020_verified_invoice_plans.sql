-- Supply @verified_invoice_plans in this session only from original invoice
-- records. A workspace can request a different plan before payment.
-- Reject duplicate evidence, even if the two sources appear to agree.
UPDATE billing_summary AS bill
JOIN (
    SELECT invoice_id, MIN(tenant_id) AS tenant_id, MIN(bill_period) AS bill_period,
           MIN(cycle) AS cycle, MIN(amount) AS amount, MIN(verified_plan) AS verified_plan
    FROM JSON_TABLE(COALESCE(@verified_invoice_plans, '[]'), '$[*]' COLUMNS (
        invoice_id INT PATH '$.id',
        tenant_id INT PATH '$.tenant_id',
        bill_period VARCHAR(255) PATH '$.billing_period',
        cycle VARCHAR(255) PATH '$.billing_cycle',
        amount VARCHAR(255) PATH '$.total_due',
        verified_plan VARCHAR(255) PATH '$.plan'
    )) AS evidence
    GROUP BY invoice_id
    HAVING COUNT(*) = 1
) AS verified ON verified.invoice_id = bill.id AND verified.tenant_id = bill.tenant_id
SET bill.plan = verified.verified_plan
WHERE bill.status = 'pending' AND bill.plan IS NULL AND bill.checkout_id IS NULL
  AND CAST(verified.bill_period AS BINARY) = CAST(bill.billing_period AS BINARY)
  AND CAST(verified.cycle AS BINARY) = CAST(bill.billing_cycle AS BINARY)
  AND CAST(verified.amount AS BINARY) = CAST(bill.total_due AS BINARY)
  AND CAST(verified.verified_plan AS BINARY) IN ('free', 'pro', 'ultra', 'enterprise');

SET @verified_invoice_plans = NULL;

-- Return unresolved invoices for manual review.
SELECT id, tenant_id, billing_period, billing_cycle, total_due
FROM billing_summary
WHERE status = 'pending' AND plan IS NULL
ORDER BY tenant_id, id;
