# Lumen Play

Lumen Play is a standalone video discovery and viewing application built with React, TypeScript and Vite. Its visual direction follows the dark glass surfaces, atmospheric gradients, bold iconography and responsive workspace layout used by Grand-Lumen.

## Current foundation

- Home, Discover, Trending, Library, History and Downloads sections
- YouTube Data API v3 search and regional popular-video discovery
- Official YouTube privacy-enhanced embedded player
- Saved-video library and watch history stored in the browser
- Dark and light appearance modes
- Responsive mobile navigation
- GitHub Pages deployment workflow

## YouTube API setup

Create a YouTube Data API v3 key in Google Cloud Console. Restrict the key to the YouTube Data API v3 and to the deployed website's HTTP referrers. Add it to the GitHub repository as an Actions secret named `VITE_YOUTUBE_API_KEY`. The key is included in the public browser bundle, so it must be restricted by API and referrer. Do not use a privileged or unrestricted server key in the frontend.

Without the key, the app shell and local library remain available, while live search and trending results show a setup message.

## Video playback and downloads

YouTube videos play through YouTube's official embedded player. Lumen Play does not extract, proxy, or independently redistribute YouTube media streams. Offline downloads are reserved for content providers that explicitly grant download rights and provide an authorized downloadable media source.

## Development

```bash
npm install
npm run dev
npm run build
```

## Deployment

The GitHub Actions workflow builds the app and deploys the `dist` directory to GitHub Pages on pushes to `main`.
