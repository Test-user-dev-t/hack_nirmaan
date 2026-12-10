import type { NotificationPreferences } from "@nirman/shared";
import { PreferencesWorkspace } from "@/components/preferences/preferences-workspace";
import { handleAccessError } from "@/lib/access";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export const metadata = { title: "Preferences" };

async function loadPreferences(): Promise<NotificationPreferences> {
  try {
    return await apiGet<NotificationPreferences>("/api/notifications/preferences");
  } catch (error) {
    handleAccessError(error);
  }
}

export default async function PreferencesPage() {
  await requireServerSession();
  const prefs = await loadPreferences();
  return <PreferencesWorkspace initialPrefs={prefs} />;
}
