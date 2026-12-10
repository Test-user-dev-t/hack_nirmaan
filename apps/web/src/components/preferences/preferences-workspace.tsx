"use client";

import { useState } from "react";
import type { NotificationPreferences } from "@nirman/shared";
import { apiPut } from "@/lib/api-client";
import { ThemeSwitch } from "@/components/theme/theme-toggle";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { toast } from "@/components/ui/toast";

export function PreferencesWorkspace({ initialPrefs }: { initialPrefs: NotificationPreferences }) {
  const [prefs, setPrefs] = useState(initialPrefs);
  const [saving, setSaving] = useState(false);

  async function update(next: { emailEnabled: boolean; pushEnabled: boolean }): Promise<void> {
    setSaving(true);
    try {
      const updated = await apiPut<NotificationPreferences>("/api/notifications/preferences", next);
      setPrefs(updated);
      toast.success("Notification preferences saved");
    } catch (e) {
      toast.error("Could not save preferences", e instanceof Error ? e.message : "Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="PERSONAL SETTINGS"
        title="Preferences"
        description="Theme and notification delivery settings for your account."
      />

      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
          <CardDescription>Choose light, dark, or system theme.</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center justify-between gap-4">
          <span className="text-sm text-ink-2">Colour theme</span>
          <ThemeSwitch />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Notifications</CardTitle>
          <CardDescription>Your in-app inbox is always active. Email and push depend on server configuration.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="flex items-center justify-between gap-4 rounded-lg border border-line p-4">
            <div>
              <p className="font-medium text-ink">Email notifications</p>
              <p className="text-xs text-ink-3">
                {prefs.emailAvailable ? "SMTP delivery configured" : "SMTP not configured on server"}
              </p>
            </div>
            <input
              type="checkbox"
              disabled={saving}
              checked={prefs.emailEnabled}
              onChange={(e) =>
                void update({ emailEnabled: e.target.checked, pushEnabled: prefs.pushEnabled })
              }
            />
          </label>
          <label className="flex items-center justify-between gap-4 rounded-lg border border-line p-4">
            <div>
              <p className="font-medium text-ink">Browser push notifications</p>
              <p className="text-xs text-ink-3">
                {prefs.pushAvailable
                  ? `${prefs.pushDevices} registered device(s)`
                  : "Web push VAPID keys not configured on server"}
              </p>
            </div>
            <input
              type="checkbox"
              disabled={saving}
              checked={prefs.pushEnabled}
              onChange={(e) =>
                void update({ emailEnabled: prefs.emailEnabled, pushEnabled: e.target.checked })
              }
            />
          </label>
        </CardContent>
      </Card>
    </div>
  );
}
