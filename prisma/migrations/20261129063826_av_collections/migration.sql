-- CreateTable
CREATE TABLE `AvCategory` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(191) NOT NULL,
    `codePrefix` VARCHAR(191) NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `AvCategory_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AvProduct` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(191) NOT NULL,
    `categoryId` INTEGER NOT NULL,
    `description` VARCHAR(191) NULL,
    `unit` ENUM('SET', 'POCKET', 'PIECE') NOT NULL DEFAULT 'PIECE',
    `purchasePrice` DECIMAL(10, 2) NOT NULL,
    `sellingPrice` DECIMAL(10, 2) NOT NULL,
    `stockQty` INTEGER NOT NULL DEFAULT 0,
    `source` VARCHAR(191) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `AvProduct_code_key`(`code`),
    INDEX `AvProduct_categoryId_idx`(`categoryId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AvStockMove` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `productId` INTEGER NOT NULL,
    `qtyChange` INTEGER NOT NULL,
    `reason` ENUM('OPENING', 'PURCHASE', 'SALE', 'ADJUST') NOT NULL,
    `at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `note` VARCHAR(191) NULL,
    `saleId` INTEGER NULL,
    `ledgerEntryId` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AvStockMove_productId_at_idx`(`productId`, `at`),
    INDEX `AvStockMove_saleId_idx`(`saleId`),
    INDEX `AvStockMove_ledgerEntryId_idx`(`ledgerEntryId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AvSale` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `billNo` INTEGER NOT NULL,
    `soldAt` DATETIME(3) NOT NULL,
    `monthKey` VARCHAR(191) NOT NULL,
    `customerName` VARCHAR(191) NULL,
    `customerPhone` VARCHAR(191) NULL,
    `mode` ENUM('CASH', 'GPAY', 'OTHER') NOT NULL DEFAULT 'CASH',
    `status` ENUM('PAID', 'PENDING') NOT NULL DEFAULT 'PAID',
    `discount` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `shipping` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `total` DECIMAL(10, 2) NOT NULL,
    `note` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `AvSale_billNo_key`(`billNo`),
    INDEX `AvSale_monthKey_idx`(`monthKey`),
    INDEX `AvSale_soldAt_idx`(`soldAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AvSaleItem` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `saleId` INTEGER NOT NULL,
    `productId` INTEGER NOT NULL,
    `qty` INTEGER NOT NULL,
    `unitPrice` DECIMAL(10, 2) NOT NULL,
    `purchasePrice` DECIMAL(10, 2) NOT NULL,

    INDEX `AvSaleItem_saleId_idx`(`saleId`),
    INDEX `AvSaleItem_productId_idx`(`productId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AvLedgerEntry` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `at` DATETIME(3) NOT NULL,
    `monthKey` VARCHAR(191) NOT NULL,
    `kind` ENUM('SALE', 'PURCHASE', 'OTHER') NOT NULL,
    `person` VARCHAR(191) NULL,
    `mode` ENUM('CASH', 'GPAY', 'OTHER') NULL,
    `received` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `sent` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `note` VARCHAR(191) NULL,
    `saleId` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `AvLedgerEntry_saleId_key`(`saleId`),
    INDEX `AvLedgerEntry_monthKey_idx`(`monthKey`),
    INDEX `AvLedgerEntry_at_idx`(`at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `AvProduct` ADD CONSTRAINT `AvProduct_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `AvCategory`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AvStockMove` ADD CONSTRAINT `AvStockMove_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `AvProduct`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AvStockMove` ADD CONSTRAINT `AvStockMove_saleId_fkey` FOREIGN KEY (`saleId`) REFERENCES `AvSale`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AvStockMove` ADD CONSTRAINT `AvStockMove_ledgerEntryId_fkey` FOREIGN KEY (`ledgerEntryId`) REFERENCES `AvLedgerEntry`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AvSaleItem` ADD CONSTRAINT `AvSaleItem_saleId_fkey` FOREIGN KEY (`saleId`) REFERENCES `AvSale`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AvSaleItem` ADD CONSTRAINT `AvSaleItem_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `AvProduct`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AvLedgerEntry` ADD CONSTRAINT `AvLedgerEntry_saleId_fkey` FOREIGN KEY (`saleId`) REFERENCES `AvSale`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
