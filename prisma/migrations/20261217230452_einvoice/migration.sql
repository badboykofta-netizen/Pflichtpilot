-- CreateTable
CREATE TABLE "ShopSettings" (
    "shop" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "street" TEXT NOT NULL,
    "zip" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "country" TEXT NOT NULL DEFAULT 'DE',
    "vatId" TEXT,
    "taxNumber" TEXT,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "contactName" TEXT NOT NULL,
    "iban" TEXT,
    "bic" TEXT,
    "kleinunternehmer" BOOLEAN NOT NULL DEFAULT false,
    "invoicePrefix" TEXT NOT NULL DEFAULT 'RE-',
    "nextNumber" INTEGER NOT NULL DEFAULT 1,
    "autoSend" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Invoice" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shop" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "orderName" TEXT NOT NULL,
    "number" TEXT,
    "isB2B" BOOLEAN NOT NULL,
    "eInvoiceRequired" BOOLEAN NOT NULL,
    "reasons" TEXT NOT NULL,
    "buyerName" TEXT,
    "buyerEmail" TEXT,
    "gross" REAL,
    "status" TEXT NOT NULL,
    "messages" TEXT NOT NULL DEFAULT '[]',
    "xml" TEXT,
    "pdf" BLOB,
    "sentAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE INDEX "Invoice_shop_createdAt_idx" ON "Invoice"("shop", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_shop_orderId_key" ON "Invoice"("shop", "orderId");
