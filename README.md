[**Open NariAid**](https://stiwarilbj.github.io/NariAid/)

NariAid is a private cycle and wellness journal. Track check-ins, view patterns, and ask about your entries. It works without an account.

## Google sign-in

Sign-in and Drive sync are optional. Create a **Web application** OAuth client in [Google Cloud](https://console.cloud.google.com/auth/clients), add `https://stiwarilbj.github.io` as an authorized JavaScript origin, and enable the Google Drive API. Configure the consent screen for your audience.

Set the GitHub repository variable `GOOGLE_OAUTH_CLIENT_ID` to the client ID, then run the **Publish NariAid to GitHub Pages** workflow. No client secret is needed.

## Privacy and local use

Entries live in the browser database. You can export a backup or opt in to Google Drive app-data sync in Privacy. Sync lasts for the sign-in session. Ask Nari searches entries locally.

For optional general guides, add your own Gemini key in Privacy. Only a fixed public topic and reference note go to Gemini. Keys stay in memory. Check your [API pricing](https://ai.google.dev/gemini-api/docs/pricing) before use.

To preview the site locally, run `python3 -m http.server 8000 --directory site` and open [localhost:8000](http://localhost:8000).
