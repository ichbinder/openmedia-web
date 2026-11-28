"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function CreateAccount() {
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setSaving(true);
    setResult(null);
    try {
      const res = await fetch("/api/backend/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setResult({ ok: true, text: `Konto für ${data.user.email} angelegt.` });
        form.reset();
      } else {
        setResult({ ok: false, text: data.error ?? "Konto konnte nicht angelegt werden." });
      }
    } catch {
      setResult({ ok: false, text: "Verbindung zum Server fehlgeschlagen." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-sm space-y-4">
      <p className="text-sm text-muted-foreground">
        Neue Konten legst nur du an. Gib der Person E-Mail und Passwort weiter.
      </p>

      {result && (
        <div
          role={result.ok ? "status" : "alert"}
          className={`flex items-center gap-2 rounded-md border px-3 py-2 text-sm ${
            result.ok
              ? "border-green-500/50 bg-green-500/10 text-green-700 dark:text-green-400"
              : "border-destructive/50 bg-destructive/10 text-destructive"
          }`}
        >
          {result.ok ? <CheckCircle2 className="size-4 shrink-0" /> : <AlertCircle className="size-4 shrink-0" />}
          {result.text}
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="new-account-name">Name</Label>
        <Input id="new-account-name" name="name" required autoComplete="off" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="new-account-email">E-Mail</Label>
        <Input id="new-account-email" name="email" type="email" required autoComplete="off" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="new-account-password">Passwort (mindestens 6 Zeichen)</Label>
        <Input
          id="new-account-password"
          name="password"
          type="password"
          required
          minLength={6}
          autoComplete="new-password"
        />
      </div>

      <Button type="submit" disabled={saving}>
        {saving ? "Wird angelegt…" : "Konto anlegen"}
      </Button>
    </form>
  );
}
