GATVer offline web app

The app's JavaScript, question bank, fonts, and styles are included in this
folder. Service workers require a secure origin, so do not open index.html
directly with file://.

To run locally without internet:

1. Extract this folder.
2. Open a terminal in this folder.
3. Run: python3 -m http.server 8000
4. Open http://localhost:8000 in a browser.
5. Keep the local server running while using the app.

The app can be installed from a supported browser. Study progress is stored
locally in that browser. AI features and GitHub Gist sync require internet.

Roboto Flex and Plus Jakarta Sans are distributed under the SIL Open Font
License 1.1. See the fonts folder for their copyright and license notices.
