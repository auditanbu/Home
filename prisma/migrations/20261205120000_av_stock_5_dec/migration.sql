-- One-time load of the 5 Dec 2026 stock sheet: 8 new pieces bought from
-- Erode (C023) and Blessy (the rest), paid by G Pay.
--
-- Adds nothing if any of these codes is already in the app (entered by hand),
-- or if the categories are not there yet (a brand-new, empty database), so
-- it can never fail the deploy or double-count stock.

SET @skip = (
  SELECT COUNT(*) FROM `AvProduct`
  WHERE `code` IN ('C022', 'C023', 'B006', 'E020', 'E021', 'E022', 'E023', 'E024')
) + (3 - (SELECT COUNT(*) FROM `AvCategory` WHERE `name` IN ('Chain', 'Bracelet', 'Earring')));

-- Noon in India on 5 Dec, the convention the spreadsheet import uses.
SET @at = '2026-12-05 06:30:00.000';

-- Cash book: one purchase line per supplier.
INSERT INTO `AvLedgerEntry` (`at`, `monthKey`, `kind`, `person`, `mode`, `received`, `sent`, `updatedAt`)
SELECT @at, '2026-12', 'PURCHASE', 'Erode', 'GPAY', 0, 75, NOW(3) FROM DUAL WHERE @skip = 0;
INSERT INTO `AvLedgerEntry` (`at`, `monthKey`, `kind`, `person`, `mode`, `received`, `sent`, `updatedAt`)
SELECT @at, '2026-12', 'PURCHASE', 'Blessy', 'GPAY', 0, 1507, NOW(3) FROM DUAL WHERE @skip = 0;

SET @erode = (SELECT MAX(`id`) FROM `AvLedgerEntry` WHERE `kind` = 'PURCHASE' AND `person` = 'Erode' AND `at` = @at AND `sent` = 75);
SET @blessy = (SELECT MAX(`id`) FROM `AvLedgerEntry` WHERE `kind` = 'PURCHASE' AND `person` = 'Blessy' AND `at` = @at AND `sent` = 1507);

-- Products, with the purchase quantity as their stock.
INSERT INTO `AvProduct` (`code`, `categoryId`, `description`, `unit`, `purchasePrice`, `sellingPrice`, `stockQty`, `source`, `isActive`, `updatedAt`)
SELECT s.code, c.id, s.description, s.unit, s.purchasePrice, s.sellingPrice, s.qty, s.source, true, NOW(3)
FROM (
  SELECT 'C023' AS code, 'Chain' AS category, 'Dollar Chain' AS description, 'PIECE' AS unit, 75 AS purchasePrice, 120 AS sellingPrice, 1 AS qty, 'Erode' AS source
  UNION ALL SELECT 'C022', 'Chain', 'Butterfly chain', 'PIECE', 103, 120, 1, 'Blessy'
  UNION ALL SELECT 'B006', 'Bracelet', NULL, 'PIECE', 103, 150, 1, 'Blessy'
  UNION ALL SELECT 'E020', 'Earring', NULL, 'SET', 20, 50, 3, 'Blessy'
  UNION ALL SELECT 'E021', 'Earring', NULL, 'SET', 56, 80, 3, 'Blessy'
  UNION ALL SELECT 'E022', 'Earring', NULL, 'SET', 56, 90, 3, 'Blessy'
  UNION ALL SELECT 'E023', 'Earring', NULL, 'SET', 67, 100, 10, 'Blessy'
  UNION ALL SELECT 'E024', 'Earring', NULL, 'SET', 67, 110, 5, 'Blessy'
) AS s
JOIN `AvCategory` AS c ON c.name = s.category
WHERE @skip = 0;

-- Stock history: each piece came in on its supplier's purchase line.
INSERT INTO `AvStockMove` (`productId`, `qtyChange`, `reason`, `at`, `ledgerEntryId`)
SELECT p.id, p.stockQty, 'PURCHASE', @at, IF(p.source = 'Erode', @erode, @blessy)
FROM `AvProduct` AS p
WHERE @skip = 0 AND p.code IN ('C022', 'C023', 'B006', 'E020', 'E021', 'E022', 'E023', 'E024');

INSERT IGNORE INTO `AvSupplier` (`name`) VALUES ('Erode'), ('Blessy');
