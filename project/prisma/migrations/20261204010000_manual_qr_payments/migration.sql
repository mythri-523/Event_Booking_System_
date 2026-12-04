ALTER TABLE "Payment" ADD COLUMN "manualReference" TEXT, ADD COLUMN "method" TEXT NOT NULL DEFAULT 'UPI_QR';
CREATE UNIQUE INDEX "Payment_manualReference_key" ON "Payment"("manualReference");
