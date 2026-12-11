import { getCurrentUser, listUsersForSettings } from "@/actions/auth";
import { fetchOperationalTasks } from "@/actions/operations";
import { TareasClient } from "./TareasClient";

export const dynamic = "force-dynamic";

export default async function TasksPage() {
  const [user, taskResult] = await Promise.all([
    getCurrentUser(),
    fetchOperationalTasks(),
  ]);
  const isManager = Boolean(user?.is_superuser || (user && user.level <= 2));
  const usersResult = isManager ? await listUsersForSettings() : { users: [] };
  const users = "users" in usersResult && Array.isArray(usersResult.users)
    ? usersResult.users
        .filter((entry) => entry.is_active)
        .map((entry) => ({
          id: entry.id,
          username: entry.username,
          email: entry.email,
        }))
    : [];

  return (
    <TareasClient
      tasks={taskResult.tasks}
      users={users}
      currentUserId={user?.id ?? ""}
      canManage={isManager}
      currentTime={new Date().toISOString()}
      error={taskResult.error || ("error" in usersResult ? usersResult.error : undefined)}
    />
  );
}
