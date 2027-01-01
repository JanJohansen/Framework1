# F1 with everything that it needs. GitHub makes it, as .github/workflows/image.yml says.
# See docs/docker-guide.md.

FROM oven/bun:1.4.2-slim AS built
WORKDIR /f1
# Only what F1 runs from, so that nothing else gets into the image because nobody thought of it.
COPY package.json bun.lock bunfig.toml tsconfig.json ./
COPY framework framework
COPY plugins plugins
COPY apps apps
# The cache is kept between the times that an image is made, and is not in the image.
RUN --mount=type=cache,target=/root/.bun/install/cache bun install --frozen-lockfile --production
# Fails when the page or a plugin cannot be made, so that there is no image that lacks something.
RUN bun framework/server/src/prepare.ts apps/home/src/app.ts

FROM oven/bun:1.4.2-slim
# Decodes MP3 files and radio stations for the players of the plugin audio.
RUN apt-get update && apt-get install --yes --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /f1
# Belongs to root, so that F1 cannot change its own program.
COPY --from=built /f1 .
RUN mkdir /data && chown bun:bun /data
ARG F1_VERSION=""
ARG F1_RELEASE=""
ENV NODE_ENV=production F1_DATA_FOLDER=/data F1_IN_CONTAINER=1 F1_VERSION=$F1_VERSION F1_RELEASE=$F1_RELEASE
USER bun
EXPOSE 4100 4101
# Through the supervisor, which keeps the log, also when F1 fails.
CMD ["bun", "framework/server/src/start.ts", "apps/home/src/app.ts"]
