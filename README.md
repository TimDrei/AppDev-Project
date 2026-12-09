# AppDev-Project

## Late fees

Run `database/late_fee_migration.sql` after `database/payment_migration.sql`
before deploying the late-fee branch. The migration adds deposit fields with
zero defaults for existing records.

The demo rate is ₱100 per started 24-hour period after the expected return time.
Set the PHP environment variable `SNAPVAULT_LATE_FEE_PHP` to a whole-peso amount
to override it. Set it to zero to disable the deduction. The deduction is capped
at the held deposit. SnapVault records the deduction and refund status without
issuing a real payment.
