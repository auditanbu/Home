-- CreateTable
CREATE TABLE `AvSupplier` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `AvSupplier_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Seed the directory with every supplier already named on a purchase.
INSERT IGNORE INTO `AvSupplier` (`name`)
SELECT DISTINCT TRIM(`person`) FROM `AvLedgerEntry`
WHERE `kind` = 'PURCHASE' AND `person` IS NOT NULL AND TRIM(`person`) <> '';
