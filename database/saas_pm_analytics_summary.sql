CREATE TABLE `analytics_summary` (
  `tenant_id` int NOT NULL,
  `total_projects` int NOT NULL DEFAULT '0',
  `active_projects` int NOT NULL DEFAULT '0',
  `total_tasks` int NOT NULL DEFAULT '0',
  `completed_tasks` int NOT NULL DEFAULT '0',
  `pending_tasks` int NOT NULL DEFAULT '0',
  `inprogress_tasks` int NOT NULL DEFAULT '0',
  `total_teams` int NOT NULL DEFAULT '0',
  `total_employees` int NOT NULL DEFAULT '0',
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`tenant_id`),
  CONSTRAINT `analytics_summary_ibfk_1` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`tenant_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
