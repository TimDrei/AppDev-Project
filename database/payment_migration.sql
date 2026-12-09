-- SnapVault Payment Management Migration

-- Add payment QR code to each shop
ALTER TABLE shop
ADD COLUMN IF NOT EXISTS PaymentQRPath VARCHAR(255) DEFAULT NULL;

-- Create payment tracking table
CREATE TABLE IF NOT EXISTS payments (
    PaymentID INT AUTO_INCREMENT PRIMARY KEY,
    RentalID INT NOT NULL,
    ShopID INT NOT NULL,

    RentalAmount DECIMAL(10,2) NOT NULL,
    DepositAmount DECIMAL(10,2) NOT NULL,
    TotalAmount DECIMAL(11,2)
        GENERATED ALWAYS AS
        (RentalAmount + DepositAmount) STORED,

    ReferenceNumber VARCHAR(100) NOT NULL,
    ProofOfPayment VARCHAR(255) NOT NULL,

    PaymentStatus ENUM(
        'Pending',
        'Verified',
        'Rejected'
    ) NOT NULL DEFAULT 'Pending',

    SubmittedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    VerifiedAt DATETIME DEFAULT NULL,
    RejectionReason VARCHAR(255) DEFAULT NULL,

    CONSTRAINT fk_payment_rental
        FOREIGN KEY (RentalID)
        REFERENCES rentals(RentalID),

    CONSTRAINT fk_payment_shop
        FOREIGN KEY (ShopID)
        REFERENCES shop(ShopID),

    CONSTRAINT uq_payment_rental UNIQUE (RentalID),

    CONSTRAINT chk_payment_amounts
        CHECK (RentalAmount >= 0 AND DepositAmount >= 0)
);