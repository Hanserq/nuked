# Connect YouTube to local Nuked

1. Open [Google Cloud Console](https://console.cloud.google.com/) with the account that will manage the project. Select or create a project named Nuked.
2. Select that project and enable [YouTube Data API v3](https://console.cloud.google.com/apis/library/youtube.googleapis.com).
3. In [Google Auth Platform](https://console.cloud.google.com/auth/overview), complete Get started if prompted. Use Nuked for the app name. Enter support and developer contact emails.
4. For a personal Google account, choose **External**, keep the app in **Testing** and add your Google email under [Audience](https://console.cloud.google.com/auth/audience) → Test users.
5. In [Data Access](https://console.cloud.google.com/auth/scopes), add only the scope `https://www.googleapis.com/auth/youtube.readonly`.
6. In [Clients](https://console.cloud.google.com/auth/clients), click **Create client**, choose **Web application**, and name it Nuked local. Under **Authorized redirect URIs** click **Add URI** and enter exactly `http://localhost:4174/api/google/callback`. No JavaScript origin is needed for this server flow.
7. Click **Create** and save the client secret immediately. Use the OAuth client ID ending in `.apps.googleusercontent.com`, not the project number or API key. The client ID is visible later under Clients. If the secret is no longer viewable, issue a new client secret through the client settings.
8. Open the local `.env` file beside package.json. Place the ID after `GOOGLE_CLIENT_ID=` and secret after `GOOGLE_CLIENT_SECRET=`. Keep this file private. Never use a VITE_ prefix, paste credentials in chat, or commit the downloaded JSON.
9. Restart the server with `npm start` after stopping its prior process. Use [the workspace](http://localhost:4174/#/workspace), create a passkey or sign in, then choose Connect YouTube. Verify the channel yourself. Nuked uses channels.list with mine=true. Check the channel name and ID. Choose My uploads or Liked videos to read that list. Each page is requested separately. Comment history opens on YouTube. Disconnect drops local access. No Google token or video list enters your saved vault. To withdraw a grant use [Google connections](https://myaccount.google.com/connections).

[Google OAuth setup](https://developers.google.com/identity/protocols/oauth2/web-server) · [YouTube authentication](https://developers.google.com/youtube/data/guides/authentication)
