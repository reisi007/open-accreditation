# Headless-Messwerte (datiert) — open-accreditation

**Zweck:** Hier liegen die datierten Messungen und Befundgeschichten, die früher
in `Agents.headless.md` standen. Die **Regeln** dazu bleiben verbindlich in
`Agents.headless.md` (bzw. im kanonischen `backend/phpunit.xml`-Kommentarblock
zur `APP_URL`); diese Datei ist die Beleglage. Zahlen sind Snapshots eines
Baums zu einem Datum — wer eine Zahl zitiert, prüft sie gegen einen Lauf
(`AGENTS.md` §2, Portabilitäts-Gate).

## Namensproblem statt Netzproblem (gemessen 2026-09-30)

`127.0.0.1:1025` und `:8025` → `Connection refused`; Container-IP `172.17.0.3` →
`Connection timed out`; `--network host` wirkungslos, weil Dockers „host" nicht
der Namespace der Shell ist. Die Schlussfolgerung „Mailpit ist strukturell
unerreichbar" wurde als dauerhafte Umgebungsgrenze festgehalten — in
`AGENTS.todo.md`, in einem Commit, in zwei Briefings an Subagenten.

Es war ein **Namensproblem**: `getent hosts dind` löst auf, `dind:8025`,
`dind:1025` und `dind:5432` sind offen. Der Compose-Stack bindet seine Ports auf
den `dind`-Container, nicht auf `localhost`; die Shell sieht `localhost` als
einen anderen Namespace. Konkret für E2E: `frontend/tests/e2e/helpers/mailpit.ts`
defaultet auf `http://localhost:8025/api/v1` — ohne
`MAILPIT_API_URL=http://dind:8025/api/v1` fallen Mail-Specs im Setup (nicht an
einer Assertion). Gemessen 2026-10-04 (Runde 24: ein verlorener Lauf).

Kosten: Zwei der Suite-Fehlschläge waren nie umgebungsbedingt, und eine ganze
Verifikationsrunde lief gegen eine erfundene Grenze. Regel dazu:
`Agents.headless.md` §2.1.

## `APP_URL` und die ~520 Fehlschläge (gemessen, volle Suite)

| `APP_URL` | Ergebnis |
|---|---|
| `https://accreditation.test` (gepinnter Wert) | **1669 passed / 0 failed / 1 skipped** |
| `http://localhost:5173` | 1131 passed / **520 failed** |
| leer | 1132 passed / **519 failed** |

Mechanismus: `MakesHttpRequests` präfixiert jede URI mit `config('app.url')`;
damit setzt `APP_URL` den Host **jeder** Suite-Anfrage. Ein Loopback-Host trifft
`MandantContextMiddleware` → `MandantContext::set(default())` → `default()` ist
`null` → `set(null)` radiert den Mandanten aus, den der Test in `setUp()`
installiert hat. 515 der 520 Fehlschläge sind das; nur 10 sind der Wert `http`
im Docblock von `VerifyLink.php`.

Frühere Verweise auf `AGENTS.todo.md` Position 39 (PHPUnit-Hermetizität,
`APP_URL`) sind **überholt**: Position 39 ist am 2026-09-30 per §4 entfernt —
implementiert (`a03e7a6`), so `AGENTS.todo.md` Kopfnotiz. Kanonisch ist jetzt
der APP_URL-Kommentarblock in `backend/phpunit.xml` (`force="true"`-Pin auf
`https://accreditation.test`) samt `tests/Feature/AppUrlHermeticityTest.php`:
der Pin gewinnt gegen `backend/.env`, **nicht** gegen eine Shell-Variable
(`APP_URL=… php artisan test` setzt `$_SERVER['APP_URL']` schon beim
Prozessstart; gemessen 517 Fehlschläge, vom Hermetizitäts-Test mit zwei Tests
sichtbar gemacht statt still anderswo rot). Wer `APP_URL` für einen Test
braucht, setzt es im Test per `config(['app.url' => …])`.

## Worker-Zahl in CI vs. lokal (Nutzerentscheid 2026-09-30, gemessen)

Entscheid: lokal höchstens zwei Ströme, CI unangetastet. Gemessene Gründe, die
beide Seiten trennen:

| | Dieser Host | GitHub-Runner |
|---|---|---|
| RAM | geteilter Container, die Kolonie ist ein Produktionsprozess | eigener, ephemerer Runner |
| Kürzer Testlauf unter Last | **3–5×** gebläht (14 → 56 ms bei 24 Spinnern auf 18 Kernen) | Rauschen ist toleriert (`retries: 2`, `maxFailures: 10`) |
| Folge von Parallelität | grüne Ampel **ohne Aussagekraft**, OOM killt `mariadbd` | ein Retry, ein Rerun |

Playwright läuft im strikten CI-Profil mit `--workers=4` (gemessen grün
2026-10-05, Position 48): der strikte Lauf mit 4 Workern zeigte weder
429-Cluster noch Mutex-Kollision. Zum damaligen Stand dokumentierte
`ci.yml:616` (`Prepare backend environment`) + `CACHE_STORE=array`-Kommentar
`:622-629` (mit `array` ist der Limiter zustandslos → kein 429) und
`ci.yml:790` (Run-Step `Run E2E-Suite`, Voll-Lauf `:866`): strikt
`--workers=4` (gemessen grün), verzeihend `:868`/`:870` mit `--workers=1`.
(Zeilenangaben sind der damalige Stand, keine Dauerreferenz.) `backend-pgsql`
läuft unabhängig davon seriell, weil paratest pro Worker eine eigene Test-DB
braucht und der Job gegen **eine** Wegwerf-DB fährt.

## `php8.5-gd` verschwindet (gemessen 2026-09-30)

Am 2026-09-30 **zweimal** gemessen: `Installed: (none)` trotz vorhandenem
Kandidaten. Ein Lauf zeigte **1672 grün**, der nächste **245 rot** — bei
**identischem** Baum. Ursache außerhalb des Projekt-Mounts (`/usr` wird bei
einem Container-Reset verworfen), nicht im Repo. Eine grüne Zahl aus früher in
derselben Sitzung ist kein Beleg über den aktuellen Host.

Heilung: `sudo apt-get install -y php8.5-gd`, danach JPEG und PNG prüfen.
Erstcheck bei ~245 gleichartigen Bild-Fehlschlägen: `php -m | grep gd`.
Regel dazu: `Agents.headless.md` §6.
