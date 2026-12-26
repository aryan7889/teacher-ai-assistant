# For any host that runs containers and has a permanent disk. Mount the disk at /data.
FROM node:22-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
RUN npm run build
# ONLINE: teacher pages stay closed until TEACHER_PASSWORD is set, even in practice mode.
ENV NODE_ENV=production ONLINE=true DATA_DIR=/data
CMD ["node", "node_modules/next/dist/bin/next", "start"]
