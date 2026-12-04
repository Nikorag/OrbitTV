# Orbit web / PWA build served by nginx.
#   docker build --build-arg APP_VERSION=1.3.2 -t orbit-web .
#   docker run -p 8080:80 orbit-web
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
# Stamp the version shown in Settings > About (the release workflow passes the tag)
ARG APP_VERSION=
RUN if [ -n "$APP_VERSION" ]; then \
      echo "export const APP_VERSION = '$APP_VERSION';" > src/lib/version.ts; \
    fi
RUN npm run build:web

FROM nginx:1.27-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist-web /usr/share/nginx/html
EXPOSE 80
