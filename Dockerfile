FROM node:20-alpine

WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000

COPY package.json ./
COPY server.js ./
COPY lib ./lib
COPY data/game-data.json ./data/game-data.json
COPY public ./public

# 存档目录挂载为卷，容器重建后玩家数据仍在。
VOLUME ["/app/data"]

EXPOSE 3000

CMD ["node", "server.js"]
