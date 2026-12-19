# NavHub Dockerfile
# 基础镜像可通过 NODE_IMAGE 覆盖为其他镜像源或本地 tag。
ARG NODE_IMAGE=docker.m.daocloud.io/library/node:24-alpine
# npm 依赖默认走国内镜像，海外网络可改为 https://registry.npmjs.org
ARG NPM_REGISTRY=https://registry.npmmirror.com
# Alpine apk 镜像
ARG APK_MIRROR=mirrors.aliyun.com

# ========== 阶段 1：构建前端静态资源 ==========
FROM ${NODE_IMAGE} AS web-build
ARG NPM_REGISTRY
WORKDIR /build/web
COPY web/package.json ./
RUN npm config set registry "$NPM_REGISTRY" \
    && npm install --no-audit --no-fund
COPY web/ ./
RUN npm run build

# ========== 阶段 2：运行时镜像 ==========
FROM ${NODE_IMAGE}
ARG NPM_REGISTRY
ARG APK_MIRROR
LABEL org.opencontainers.image.title="NavHub" \
      org.opencontainers.image.version="1.0.1" \
      org.opencontainers.image.description="轻量级个人导航面板，支持 Docker 部署"

ENV NODE_ENV=production \
    PORT=3456 \
    DATA_DIR=/app/data \
    TZ=Asia/Shanghai \
    RUN_AS_NODE=1

WORKDIR /app

# 安装时区数据（容器日志使用本地时间）与 su-exec（启动后降权）
RUN if [ -f /etc/apk/repositories ]; then \
      sed -i "s|dl-cdn.alpinelinux.org|${APK_MIRROR}|g" /etc/apk/repositories; \
    fi \
    && apk add --no-cache tzdata su-exec \
    && npm config set registry "$NPM_REGISTRY" \
    && npm cache clean --force

# 先安装后端依赖（利用 Docker 层缓存）
COPY server/package.json ./server/
RUN cd server && npm install --omit=dev --no-audit --no-fund \
    && npm cache clean --force

# 拷贝后端代码与前端构建产物
COPY server/ ./server/
COPY --from=web-build /build/web/dist ./web/dist

COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN sed -i 's/\r$//' /usr/local/bin/docker-entrypoint.sh \
    && chmod +x /usr/local/bin/docker-entrypoint.sh \
    && mkdir -p /app/data/uploads \
    && chown -R node:node /app

VOLUME ["/app/data"]
EXPOSE 3456

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3456)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
CMD ["node", "server/index.js"]
