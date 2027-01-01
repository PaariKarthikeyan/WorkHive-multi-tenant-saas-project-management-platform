CREATE TABLE `tenant_metrics` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tenant_id` int NOT NULL,
  `period` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `total_tasks` int NOT NULL DEFAULT '0',
  `total_projects` int NOT NULL DEFAULT '0',
  `active_users` int NOT NULL DEFAULT '0',
  `tasks_completed` int NOT NULL DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_metrics_tenant_period` (`tenant_id`,`period`),
  CONSTRAINT `tenant_metrics_ibfk_1` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`tenant_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
