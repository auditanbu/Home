-- AlterTable
ALTER TABLE `AvLedgerEntry` ADD COLUMN `parentId` INTEGER NULL,
    MODIFY `kind` ENUM('SALE', 'PURCHASE', 'PURCHASE_RETURN', 'OTHER') NOT NULL;

-- AlterTable
ALTER TABLE `AvStockMove` ADD COLUMN `unitCost` DECIMAL(10, 2) NULL,
    MODIFY `reason` ENUM('OPENING', 'PURCHASE', 'SALE', 'RETURN', 'ADJUST') NOT NULL;

-- CreateIndex
CREATE INDEX `AvLedgerEntry_parentId_idx` ON `AvLedgerEntry`(`parentId`);

-- AddForeignKey
ALTER TABLE `AvLedgerEntry` ADD CONSTRAINT `AvLedgerEntry_parentId_fkey` FOREIGN KEY (`parentId`) REFERENCES `AvLedgerEntry`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Courier/travel lines already saved with a purchase were written as separate
-- "Others" lines in the same transaction: same instant, same supplier. Link
-- them to that purchase so editing it edits them too. Only purchases that
-- brought stock in (made in the app, not imported from the Excel) qualify.
CREATE TEMPORARY TABLE `AvPurchaseLink` AS
SELECT o.`id` AS `extraId`, MIN(p.`id`) AS `purchaseId`
FROM `AvLedgerEntry` o
JOIN `AvLedgerEntry` p
  ON p.`kind` = 'PURCHASE'
 AND p.`at` = o.`at`
 AND p.`person` <=> o.`person`
 AND ABS(TIMESTAMPDIFF(SECOND, p.`createdAt`, o.`createdAt`)) <= 5
 AND EXISTS (SELECT 1 FROM `AvStockMove` m WHERE m.`ledgerEntryId` = p.`id`)
WHERE o.`kind` = 'OTHER' AND o.`saleId` IS NULL
GROUP BY o.`id`;

UPDATE `AvLedgerEntry` e
JOIN `AvPurchaseLink` l ON l.`extraId` = e.`id`
SET e.`parentId` = l.`purchaseId`;

DROP TEMPORARY TABLE `AvPurchaseLink`;

-- Purchase lines made before this kept no price of their own: take the
-- product's purchase price, which each purchase set when it was saved.
UPDATE `AvStockMove` m
JOIN `AvProduct` p ON p.`id` = m.`productId`
SET m.`unitCost` = p.`purchasePrice`
WHERE m.`reason` = 'PURCHASE' AND m.`unitCost` IS NULL;
