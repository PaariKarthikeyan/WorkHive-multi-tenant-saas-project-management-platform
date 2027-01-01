UPDATE tenants SET billing_cycle='monthly' WHERE billing_cycle IS NULL;
ALTER TABLE tenants MODIFY billing_cycle enum('monthly','annual','lifetime') NOT NULL DEFAULT 'monthly';
ALTER TABLE billing_summary
  ADD COLUMN plan enum('free','pro','ultra','enterprise') DEFAULT NULL,
  ADD COLUMN billing_cycle enum('monthly','annual','lifetime') NOT NULL DEFAULT 'monthly';
