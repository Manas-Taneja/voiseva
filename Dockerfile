# VoiSeva: static web app plus a Node server for the optional language model.
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY decision.js server.mjs core.mjs nearby.mjs intent.schema.json index.html privacy.html styles.css app.js interpreter.js locales.js ./
COPY voiseva.png voiseva-icon.png ./
COPY forms ./forms
ENV PORT=80
EXPOSE 80
CMD ["node", "server.mjs"]
