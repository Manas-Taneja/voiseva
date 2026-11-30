# VoiSeva: static web app plus a tiny dependency-free Node server for the optional language model.
FROM node:22-alpine
WORKDIR /app
COPY server.mjs core.mjs index.html styles.css app.js interpreter.js locales.js ./
ENV PORT=80
EXPOSE 80
CMD ["node", "server.mjs"]
