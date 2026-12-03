FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install --omit=dev --legacy-peer-deps

COPY server.ts tsconfig.json ./
COPY server ./server
COPY src/types.ts ./src/types.ts

ENV NODE_ENV=production

CMD ["npm", "start"]
