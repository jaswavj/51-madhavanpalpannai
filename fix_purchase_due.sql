/*
  Convert purchase bills that were auto-paid by mistake into full due.

  What it does:
  - paid -> 0
  - balance -> total  (full amount becomes due)
  - supplier_account.balance += that wrongly paid amount
    so 2 purchases for the same supplier both become due (summed)

  Later supplier collections (Credit > Supplier Payment) are left as-is.

  1) Run the PREVIEW.
  2) If the rows look right, run the UPDATE block.
*/

USE madhavan;

/* ========== 1. PREVIEW ========== */
SELECT
  p.id,
  p.prno,
  p.invno,
  s.id AS supplier_id,
  s.name AS supplier_name,
  p.ent_date,
  p.total,
  p.paid AS paid_now,
  p.balance AS due_now,
  p.total AS due_after,
  p.paid AS extra_due_to_add
FROM madhavan.prod_purchase p
JOIN madhavan.prod_supplier s ON s.id = p.deal_id
WHERE IFNULL(p.is_cancelled, 0) = 0
  AND IFNULL(p.is_po, 0) = 0
  AND IFNULL(p.invno, '') <> ''
  AND p.paid > 0.001
ORDER BY s.name, p.id;

SELECT
  s.id AS supplier_id,
  s.name AS supplier_name,
  sa.balance AS account_due_now,
  COUNT(*) AS bills_to_fix,
  ROUND(SUM(p.paid), 2) AS extra_due_to_add,
  ROUND(IFNULL(sa.balance, 0) + SUM(p.paid), 2) AS account_due_after
FROM madhavan.prod_purchase p
JOIN madhavan.prod_supplier s ON s.id = p.deal_id
LEFT JOIN madhavan.supplier_account sa ON sa.supplier_id = s.id
WHERE IFNULL(p.is_cancelled, 0) = 0
  AND IFNULL(p.is_po, 0) = 0
  AND IFNULL(p.invno, '') <> ''
  AND p.paid > 0.001
GROUP BY s.id, s.name, sa.balance
ORDER BY s.name;

/* ========== 2. UPDATE (run once) ========== */
USE madhavan;
START TRANSACTION;

DROP TEMPORARY TABLE IF EXISTS madhavan.tmp_fix_purchase_due;
CREATE TEMPORARY TABLE madhavan.tmp_fix_purchase_due AS
SELECT
  p.id AS prid,
  p.deal_id AS supplier_id,
  p.paid AS extra_due
FROM madhavan.prod_purchase p
WHERE IFNULL(p.is_cancelled, 0) = 0
  AND IFNULL(p.is_po, 0) = 0
  AND IFNULL(p.invno, '') <> ''
  AND p.paid > 0.001;

UPDATE madhavan.prod_purchase p
JOIN madhavan.tmp_fix_purchase_due t ON t.prid = p.id
SET
  p.paid = 0,
  p.balance = p.total;

UPDATE madhavan.prod_purchase_supplier_payment sp
JOIN madhavan.tmp_fix_purchase_due t ON t.prid = sp.prid
SET
  sp.paid = 0,
  sp.balance = sp.total;

UPDATE madhavan.prod_purchase_supplier_payment_details d
JOIN madhavan.prod_purchase_supplier_payment sp ON sp.id = d.supPayId
JOIN madhavan.tmp_fix_purchase_due t ON t.prid = sp.prid
SET
  d.paid = 0,
  d.balance = d.payable,
  d.notes = 'Purchase due (auto-paid corrected)';

UPDATE madhavan.prod_ledger l
JOIN madhavan.tmp_fix_purchase_due t ON t.prid = l.bill_id
SET
  l.cash_paid = 0,
  l.bank_paid = 0
WHERE l.bill_type = 5;

INSERT INTO madhavan.supplier_account (supplier_id, advance, balance)
SELECT t.supplier_id, 0, ROUND(SUM(t.extra_due), 2)
FROM madhavan.tmp_fix_purchase_due t
GROUP BY t.supplier_id
ON DUPLICATE KEY UPDATE
  balance = madhavan.supplier_account.balance + VALUES(balance);

DROP TEMPORARY TABLE IF EXISTS madhavan.tmp_fix_purchase_due;

/* Check result, then COMMIT; or ROLLBACK; */
SELECT p.id, p.prno, p.invno, s.name, p.total, p.paid, p.balance
FROM madhavan.prod_purchase p
JOIN madhavan.prod_supplier s ON s.id = p.deal_id
WHERE IFNULL(p.is_cancelled, 0) = 0
  AND IFNULL(p.is_po, 0) = 0
  AND IFNULL(p.invno, '') <> ''
ORDER BY s.name, p.id;

SELECT s.id, s.name, sa.balance AS supplier_due
FROM madhavan.supplier_account sa
JOIN madhavan.prod_supplier s ON s.id = sa.supplier_id
WHERE sa.balance > 0
ORDER BY s.name;

COMMIT;
-- ROLLBACK;
