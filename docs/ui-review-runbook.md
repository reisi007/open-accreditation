# UI-Review-Runbook (Design-QA-Loop) — open-accreditation

**Vor jedem Lauf dieses Loops MUSS diese Datei gelesen werden.**
Die verbindlichen Regeln (Trennung vom E2E, Severities, Blockade, Abgrenzung)
stehen in `AGENTS.md` §7 „Visuelle Verifikation / UI-Review"; hier steht nur die
Ausführung. Für Badge-PDFs zusätzlich MUSS `features/badges-qr.md` →
„Visuelle Verifikation des gerenderten PDF" gelesen werden (Messwerte,
Render-Vertrag, Stolperfallen).

## Konfiguration und Ablage

- **Route-Manifest:** `frontend/tests/screenshots/ui-review.config.ts` —
  **nicht** im Frontend-Wurzelverzeichnis; Quelle der Wahrheit für
  Routes × States × Viewports. Generischer Spec:
  `frontend/tests/screenshots/ui-screenshots.spec.ts`, alle Tests mit Tag
  `@screenshot`.
- **Eigene Config:** `frontend/playwright.screenshots.config.ts`
  (Desktop Chrome 1920×950 + Mobile Chrome/Galaxy A55; fix 2 Worker wegen
  Backend-Login-Throttle).
- **Ausführen NUR via** `cd frontend && pnpm test:screenshots`
  (= `playwright test -c playwright.screenshots.config.ts`) — läuft **nicht**
  in der Standard-E2E-Suite und **nicht** im CI-E2E-Job.
- **Ablage:** `test-artifacts/ui-review/`, ganz ausserhalb von `test-results/`
  (Playwright leert `outputDir` rekursiv vor dem ersten Test). Layout:
  `<state>/<viewport>/<name>.png`, `-sec-N.png`, `<name>.meta.json`,
  `prev/<datei>` = **eine** Generation.

## Schritt 1 — Capture

Dev-Server (Vite 5173) + Backend (8000) laufen lassen — die Screenshot-Config
hat **kein** `webServer` und nutzt `baseURL` aus `E2E_BASE_URL` (Default 5173)
→ `cd frontend && pnpm test:screenshots`. Pro Route × State
(`filled`/`empty`) × Viewport entstehen ein **Full-Page-PNG** plus
**Section-Captures** (`<name>-sec-N.png`, Scroll in 80-%-Schritten) — zusammen
die „Bänder". **Und** für die Ausweis-Route zusätzlich das **gerenderte PDF**
(siehe Schritt 1a).

`cd frontend && node scripts/ui-review-captures.mjs` liefert den
Sammelbericht inkl. Δ zur Vorergeneration **und** das
`Reproduzierbar:`-Urteil. `ja` setzt voraus: ein **nichtleerer** Batch, jede
Zeile hat einen Vorgänger, der Batch stammt aus **einer** Generation
(`runKeys.length === 1`), und **keine Bandzahl hat sich geändert**. Bei `nein`
alle zutreffenden Gründe nennen: leerer Batch; Zeilen ohne Vorgänger
(Erstlauf/partieller Re-Capture); mehrere Lauf-Keys (mit den Keys — gemischte
Generation durch partiellen Re-Capture, übersprungene Route oder Fehlschlag);
geänderte Bandzahlen (Anzahl und Liste aus dem Bericht). Hinweis: Der Reporter
nennt die letzten drei Gründe; ein leerer Batch scheitert ebenfalls am
`ja`-Kriterium, hat aber derzeit keinen eigenen `whyNot`-Text.
Schlägt ein Screenshot-Test fehl, ist Harness oder Seite kaputt — zuerst fixen.

### Schritt 1a — Gerendertes PDF statt Editor-Screenshot (`PDF-VISION`)

Für **Badge-/Ausweis-PDFs** (dompdf) ist `playwright.screenshots` nicht das
Werkzeug. Der wiederholbare Weg ist **ein Skript**:

```bash
bash scripts/pdf-to-png-vision.sh <file.pdf> [-o OUTDIR] [-d DENSITY] [--keep-step1]
```

Es prüft seine Werkzeuge namentlich, kündigt jeden Fallback **laut** an,
verifiziert das Ergebnis und beendet sich ungleich 0, wenn etwas fehlt oder das
Bild nicht vertrauenswürdig ist (u. a. Exit 3, wenn nur `sips` verfügbar ist).
Danach die PNGs wie in Schritt 2 geprüft; Checkliste: QR-Position,
Feld-Überlappung, Abschneiden, Kontrast, Font-Skalierung. Das Skript wird
**nicht** aufgeweicht, wenn ein Werkzeug fehlt — ein Skript, das ohne Prüfung
grün durchläuft, ist schlimmer als keines.

- **Über den echten Export-Weg**, nie ein direkt aufgerufenes `renderPdf()` im
  Test: Route `POST /api/admin/accreditations/{id}/badges/export` (**POST mit
  Body**, nicht GET) mit `{format:'pdf', template_id}` via `page.request` aus
  dem Browser-Kontext (httpOnly-Cookie der echten Anmeldung; vor dem Login →
  **401**).
- **Postcondition, die dem Backend fehlt:** Seiten == freigegebene Anträge.
- Die PNGs liegen **neben** den Editor-Aufnahmen, damit beide in **einem**
  Batch liegen.

## Schritt 2 — Vision-Analyse

Die PNG-Pfade liest **das Modell selbst** (jedes konfigurierte Modell ist
vision-fähig; einen Vision-Subagenten braucht der Loop nicht). **Nur**
subjektive oder feingranulare Bilder liest das Modell **erneut selbst** mit
einer konkreten Frage nach (Skill `ui-review`: re-read, do not guess) — es gibt
keinen Vision-Subagenten mehr, und der Report wird nicht mit unsicheren
Befunden gefüllt. Max. **10 Bilder pro Batch**; Batching-Reihenfolge: erst nach
State (`filled` → `empty`), dann Viewport (desktop → mobile).

## Schritt 3 — Findings-Report

Konsolidierter Bericht je Befund `Severity | Screenshot | Finding | Suggested
fix` (Template im Skill `ui-review`); Severities
`critical/high/medium/low`; **`critical`/`high` blockieren das Verdict
`APPROVED`** (→ eigene Fix-Todos, wie das Verifikations-Gate; `AGENTS.md` §5
Build-Agent Punkt 4). **Bandzahl und Section-PNG-Anzahl im Findings-Report
nennen** — sie sind das Mass, mit dem ein Batch überprüfbar wird.

Geprüft wird gegen die Checklist des **UI-Review-Skills**.

## Schritt 4 — Fix-Loop

Fixes delegieren (Implementer + separater Verifikator, `AGENTS.md` §5) →
**Re-Capture nur der betroffenen Routen**
(`cd frontend && pnpm test:screenshots -g <routenname>`) → **old vs new** wird
verglichen, die Behebung bestätigt bzw. neue Befunde gemeldet; gesamten
betroffenen Batch re-verifizieren, bevor der Loop geschlossen wird.

**Badge-Editor-Änderung (STRICT):** Beim Re-Capture müssen
`admin-badge-editor-edit` **und** der gedruckte Badge-Export im selben
gefilterten Lauf enthalten sein, damit die PDF-Aufnahme nicht veraltet ist.
Zum Beispiel:
`cd frontend && pnpm test:screenshots -g 'admin-badge-editor-edit|printed badge export'`.
`-g print` allein erfasst den Editor nicht (`frontend/tests/screenshots/badge-print.spec.ts:49,76-84`
warnt ausdrücklich davor); beide Ansichten gehören in denselben Vision-Batch.

## Wann ein Verdict dieses Loops etwas bedeutet (STRICT)

Drei Abnahmeprüfungen, nicht Behauptungen darüber, was der Harness heute tut:

1. **Die Artefaktmenge ist reproduzierbar.** Drei Läufe in Folge ergeben
   dieselbe Section-Anzahl, und die Bandzahl steht als **Zahl** neben den
   Bildern. (Drei Läufe **ohne** E2E-Lauf dazwischen sind der Test, ein
   Screenshot-Lauf **nach** einem E2E-Lauf ist ein **anderer** Test.)
2. **Ein Re-Capture erhält das „alt".** Ein `-g`-Lauf lässt die unbetroffenen
   Routen **bit-identisch** erhalten **und** legt der betroffenen Route ihr
   vorheriges Bild als Vergleichsstück bei.
3. **Der geprüfte Umfang ist der ganze, nicht der sichtbare.** Die Anzahl der
   Section-PNGs wird **mitgezählt** und im Findings-Report genannt. Ein Batch,
   dessen Umfang niemand beziffern kann, ist kein Verdict.
