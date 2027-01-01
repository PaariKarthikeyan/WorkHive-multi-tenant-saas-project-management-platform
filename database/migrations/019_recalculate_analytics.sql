-- Run while project and task writes are paused. Count projects independently
-- so a project with several tasks contributes once to the project totals.
INSERT INTO analytics_summary
    (tenant_id, total_projects, active_projects, total_tasks,
     completed_tasks, pending_tasks, inprogress_tasks)
SELECT t.tenant_id, COALESCE(p.projects_count, 0), COALESCE(p.active_count, 0),
       COALESCE(a.tasks_count, 0), COALESCE(a.completed_count, 0),
       COALESCE(a.pending_count, 0), COALESCE(a.progress_count, 0)
FROM tenants AS t
LEFT JOIN (
    SELECT tenant_id, COUNT(*) AS projects_count, SUM(status = 'active') AS active_count
    FROM projects
    GROUP BY tenant_id
) AS p ON p.tenant_id = t.tenant_id
LEFT JOIN (
    SELECT project.tenant_id, COUNT(*) AS tasks_count,
           SUM(task.status = 'completed') AS completed_count,
           SUM(task.status = 'pending') AS pending_count,
           SUM(task.status = 'in_progress') AS progress_count
    FROM tasks AS task
    JOIN projects AS project ON project.project_id = task.project_id
    GROUP BY project.tenant_id
) AS a ON a.tenant_id = t.tenant_id
ON DUPLICATE KEY UPDATE
    total_projects = COALESCE(p.projects_count, 0),
    active_projects = COALESCE(p.active_count, 0),
    total_tasks = COALESCE(a.tasks_count, 0),
    completed_tasks = COALESCE(a.completed_count, 0),
    pending_tasks = COALESCE(a.pending_count, 0),
    inprogress_tasks = COALESCE(a.progress_count, 0);
