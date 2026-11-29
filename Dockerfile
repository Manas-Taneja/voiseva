# VoiSeva is a static web app: plain HTML, CSS and JavaScript, no build step.
FROM nginx:1.27-alpine
COPY index.html styles.css app.js interpreter.js locales.js /usr/share/nginx/html/
EXPOSE 80
