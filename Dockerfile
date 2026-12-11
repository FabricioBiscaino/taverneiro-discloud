FROM node:24.17.0-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates python3 python3-venv ffmpeg fontconfig libopus0 && rm -rf /var/lib/apt/lists/*
RUN mkdir -p /app /home/discloud && chown 1000:1000 /app /home/discloud
WORKDIR /app
COPY --chown=1000:1000 package.json requirements.txt ./
COPY --chown=1000:1000 assets/discloud/npm-lock.json ./package-lock.json
USER 1000:1000
ENV HOME=/home/node
RUN npm ci --omit=dev --no-audit --no-fund && python3 -m venv --copies .venv && .venv/bin/python -m pip install --no-cache-dir -r requirements.txt
COPY --chown=1000:1000 . .
ENV DATA_DIR=/home/discloud/taverneiro PUBLIC_ORIGIN=https://taverneiro.discloud.app TAVERNA_REQUIRE_IMPORT=1 TAVERNA_AUTO_START=0 FFMPEG_PATH=/usr/bin/ffmpeg YTDLP_PATH=/app/.venv/bin/yt-dlp
EXPOSE 8080
CMD ["node", "scripts/discloud/image-entry.js"]
