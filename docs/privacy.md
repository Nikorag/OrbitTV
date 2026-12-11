---
layout: default
title: Privacy
nav_order: 10
---

# Privacy
{: .no_toc }

Orbit only talks to the servers you configure (your media server and your playlist and guide URLs) plus TMDB and TVMaze for artwork lookups. Programme titles are sent to those two services to find pictures; nothing else is. The app also sends anonymous usage statistics to Google Analytics: an event when the app opens, with the app version, the platform (Fire OS or Vega OS) and a random per-install ID that isn't tied to you or any account (Google also sees the device's IP address and derives a rough location and device type from it). Channels, titles, server addresses and credentials are never included. Turn it off under Settings > Display > Usage statistics. Settings and the media server's access token (or Plex token) are stored on the device. The app allows plain-HTTP connections because home servers usually don't have certificates.

**Web image.** The Docker image (`ghcr.io/nikorag/orbittv`) serves the browser build and a `/proxy` route that lets the page reach plain-HTTP servers on your network. That route has no login of its own: anyone who can open the site can make requests through it to the hosts it allows (home-network addresses by default). Don't expose the container to the internet without authentication in front of it (a reverse proxy with auth, a VPN or Tailscale). `ORBIT_PROXY=0` turns the route off and `ORBIT_PROXY_ALLOW` (a regex) adds hosts; see the comments in [`docker/default.conf.template`](https://github.com/Nikorag/OrbitTV/blob/main/docker/default.conf.template).
