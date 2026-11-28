# Static build served by nginx on Cloud Run. No server-side game logic, no database.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
COPY deploy/nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
# Cloud Run sets $PORT; the nginx image substitutes it into the template at start.
ENV PORT=8080
EXPOSE 8080
