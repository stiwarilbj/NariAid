[**Open NariAid**](https://stiwarilbj.github.io/NariAid/)

NariAid is a private cycle and wellness journal where you can track check-ins, explore patterns and ask about your entries without creating an account

## Google sign-in

To enable optional sign-in and Drive sync, create a **Web application** OAuth client in [Google Cloud](https://console.cloud.google.com/auth/clients), add `https://stiwarilbj.github.io` as an authorized JavaScript origin, enable the Google Drive API and configure the consent screen for your audience

Set the GitHub repository variable `GOOGLE_OAUTH_CLIENT_ID` to the client ID and run the **Publish NariAid to GitHub Pages** workflow, with no client secret needed

## Privacy and local use

Entries live in the browser database, where you can export a backup or opt in to Google Drive app-data sync in Privacy for the current sign-in session, while Ask Nari searches entries locally

For optional general guides, add your own Gemini key in Privacy, where it stays in memory and only a fixed public topic and reference note go to Gemini, so check your [API pricing](https://ai.google.dev/gemini-api/docs/pricing) before use

To preview the site locally, run `python3 -m http.server 8000 --directory site` and open [localhost:8000](http://localhost:8000)
