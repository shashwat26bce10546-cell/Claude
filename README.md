# Potdar Organics – Expense Tracker (Android)

Android app to track all business expenses of Potdar Organics.
Phones and the PC app share live data through a Google Sheet.

- `android/` – Android app (WebView + native sync bridge). UI is `android/app/src/main/assets/index.html`.
- `apps-script/Code.gs` – Google Apps Script that turns the Google Sheet into the shared database.
- `apk/PotdarExpenses.apk` – the built app (made by GitHub Actions on every push).

## Install on a phone
1. Download `apk/PotdarExpenses.apk` to the phone and open it.
2. Allow "Install unknown apps" when Android asks.
3. Open the app > Settings. Type your name, the sync link and the key.

## Set up the shared Google Sheet (one time)
See the comment at the top of `apps-script/Code.gs`.
