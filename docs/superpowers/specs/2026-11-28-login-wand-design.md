# Login-Wand für mediatoken.de — Design

Stand 2026-11-28. Anlass: Die Platte von `openmedia-prod` lief voll, Hauptursache war der
Next.js-Bilder-Cache `/app/.next/cache/images` (170 138 Dateien, 8,8 GB). Die Startseite war ohne
Login offen und liefert 245 `/_next/image`-Bilder. Wer die Seite durchstöbert (vermutlich Bots),
erzeugt für jedes Poster in jeder Breite eine neue Cache-Datei.

## Ziel

Ohne Login sieht man nur die Anmeldung. Keine Seite zeigt Filme, Serien oder Bilder, und
`/_next/image` erzeugt ohne Login kein Bild. Mit Login bleibt alles wie heute.

## Wo die Wand sitzt

Eine Next.js-16-`proxy.ts` (früher `middleware.ts`, läuft in Next 16 in Node.js) vor allen Wegen
der Webseite. Der `matcher` schließt `/_next/image` absichtlich **nicht** aus. Die Next-Doku sagt:
ohne Ausschluss läuft die Proxy auch für `_next/image`. Lokal geprüft (`next build` + `next start`):
`/_next/image?...` ohne Login → 401, Cache-Ordner bleibt leer; mit Login → 200, eine Cache-Datei.

**Was als „angemeldet“ zählt:** Das Cookie `cinescope_token` (httpOnly, setzt heute schon
`/api/backend/[...path]/route.ts` beim Login). Die Proxy fragt `GET {BACKEND_URL}/auth/me` mit dem
Token. Nur `200` lässt durch. Ein erfundenes Cookie hilft also nicht. Gültige Antworten werden
60 s im Speicher gehalten, gleichzeitige Anfragen teilen sich eine Prüfung (sonst 245 `/auth/me`
pro Startseite). Ungültige werden nicht gemerkt. Ein JWT-Prüfen in der Webseite selbst bräuchte
`JWT_SECRET` im Web-Container — mehr Geheimnis-Verteilung, darum nicht.

**Antwort ohne Login:**

- Seite (`GET`/`HEAD`) → 307 auf `/login?redirect=<Pfad>`. Die Login-Seite kann `redirect` schon.
- `/_next/*` (Bilder, RSC) oder jede andere Methode als `GET`/`HEAD` → 401 ohne Inhalt.

## Was ohne Login offen bleibt — und warum

| Weg | Warum offen |
|---|---|
| `GET /login` | Anmelden muss gehen. Nur Lesen: ein `POST` mit `Next-Action` würde sonst jede Server Action auf dieser Route ausführen. |
| `/_next/static/*` | JS/CSS/Schriften der Login-Seite. Feste Build-Dateien, erzeugen nichts auf der Platte. |
| `/favicon.ico` | Symbol der Login-Seite. |
| `/robots.txt` | `Disallow: /` — höfliche Crawler kommen gar nicht erst. |
| `/api/backend/*` | Login, `auth/me`, Logout laufen hier. Die API prüft jeden anderen Aufruf selbst; sie ist unter `api.mediatoken.de` ohnehin öffentlich. Erzeugt keine Dateien in der Webseite. |

Alles andere (auch `/register`, `public/*.svg`, unbekannte Pfade) leitet auf die Anmeldung.

## Abmelden muss das Cookie löschen

Heute löscht Abmelden nur das Token in `localStorage` (`logoutUser` in `src/lib/auth.ts`). Das
httpOnly-Cookie bleibt, nach einem Neuladen ist man wieder angemeldet. Mit der Wand wäre man nach
dem Abmelden also weiter drin. Darum: `logoutUser` ruft `POST /api/backend/auth/logout` (die Route
löscht das Cookie, die API antwortet `{success:true}`), danach geht der Browser auf `/login`.

Nach Login und Logout lädt der Browser die Seite ganz neu (`window.location.replace`). Grund: Der
Next-Router hat die Links im Header schon vorab geladen. Vor dem Login sind das Umleitungen auf
`/login`, nach dem Logout echte Seiten. Ein Router-Wechsel würde diese alten Antworten benutzen;
lokal im Produktions-Build blieb man so nach dem Login leer auf `/login` hängen.

`?redirect=` nimmt nur Ziele auf dieser Seite an (`safeRedirectPath`), sonst `/`.

## Nicht betroffen

Apple-TV-App, Jellyfin-Plugin, Browser-Erweiterung und Uploader sprechen nur mit
`api.mediatoken.de` (eigener Caddy-Block `api:4000`), Downloads laufen über `*.dl.mediatoken.de`
(eigener Block). Bilder holt die Apple-TV-App direkt von `image.tmdb.org`. Kein Nachbar-Repo
braucht eine Seite von `mediatoken.de`; die Apple-TV-App nennt `mediatoken.de` nur als Text
(„Profil → Geschmack“, dafür meldet man sich an).

## Entscheidungen des Users (2026-11-28)

1. Bilder-Cache fest begrenzen: `images.maximumDiskCacheSize: 1_000_000_000` (1 GB). Ohne Wert
   nimmt Next 16.4.6 die Hälfte des freien Platzes beim Start (`disk-lru-cache.external.js`).
2. `public/robots.txt` mit `Disallow: /`, im `matcher` offen.
3. Keine Zugriffs-Logs in Caddy.
4. Keine offene Registrierung mehr: Die Seite `/register` ist weg, `POST /auth/register` in
   openmedia-api antwortet außerhalb von `NODE_ENV=test` mit 404 (die Test-Suiten legen ihre Nutzer
   weiter darüber an).
5. Neue Konten legt ein Admin im Browser an: Reiter „Konten“ auf `/admin/config`, API
   `POST /admin/users`. Admin ist, wessen E-Mail in `ADMIN_EMAILS` (API-Umgebung) steht —
   dieselbe Sperre (`requireAdmin`) schützt schon die Hetzner-, Usenet- und VPN-Zugangsdaten.
   Zusätzlich nimmt der Weg nur den Passwort-Login an, keine `om_`-Tokens von Erweiterung oder
   Plugin. Offen als Folge-Auftrag: Bremse für Login-Fehlversuche (es gibt heute keine).

## „Sitzung abgelaufen“ nur bei echter Sitzung

Die Login-Seite ist jetzt die Eingangstür. Bisher zeigte sie bei jedem ersten Besuch „Deine Sitzung
ist abgelaufen“, weil `/auth/me` ohne Token 401 liefert. Jetzt nur noch, wenn der Browser ein Token
hatte (abgelaufen oder abgelehnt).

## Tests

- Vitest für `proxy.ts` und `session.ts` (offen/zu, Cookie-Prüfung, Merken, Bild-Weg).
- Vitest für `logoutUser` (ruft Logout-Route).
- Lokal mit Playwright: ohne Login nur Anmeldung, `/_next/image` ohne Login → kein Cache-File;
  mit Login Startseite, Film, Serie, Suche, Abspielen.
